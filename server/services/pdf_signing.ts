import "server-only"
import { createHash, createPrivateKey, X509Certificate } from "node:crypto"
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib"
import { SignPdf } from "@signpdf/signpdf"
import { P12Signer } from "@signpdf/signer-p12"
import forge from "node-forge"
import { breakTextIntoLines, PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { ApiError } from "@/server/http"
import type { PdfJob } from "@/server/models/pdf_jobs"

export function load_signing_certificate() {
  const encoded = process.env.PDF_SIGNING_P12_BASE64
  if (!encoded)
    throw new ApiError(
      503,
      "pdf_not_configured",
      "A PDF signing certificate is required"
    )

  const bytes = Buffer.from(encoded, "base64")
  const passphrase = process.env.PDF_SIGNING_P12_PASSWORD ?? ""
  try {
    const { asn1, pkcs12, pki } = forge
    const bundle = pkcs12.pkcs12FromAsn1(
      asn1.fromDer(bytes.toString("binary")),
      false,
      passphrase
    )
    const keyType = pki.oids.pkcs8ShroudedKeyBag
    const certType = pki.oids.certBag
    const key = bundle.getBags({ bagType: keyType })[keyType]?.[0]?.key
    if (!key) throw new Error("Missing RSA private key")
    const privateKey = createPrivateKey(pki.privateKeyToPem(key))
    const certificate = bundle
      .getBags({ bagType: certType })
      [certType]?.flatMap(({ cert }) =>
        cert ? [new X509Certificate(pki.certificateToPem(cert))] : []
      )
      .find((cert) => cert.checkPrivateKey(privateKey))
    const now = Date.now()
    if (
      !certificate ||
      Date.parse(certificate.validFrom) > now ||
      Date.parse(certificate.validTo) <= now
    )
      throw new Error("Missing or expired signing certificate")

    return {
      bytes,
      passphrase,
      fingerprint: certificate.fingerprint256.replaceAll(":", "").toLowerCase(),
    }
  } catch {
    throw new ApiError(
      503,
      "invalid_pdf_certificate",
      "The PDF signing certificate could not be loaded"
    )
  }
}

export async function sign_agreement_pdf(
  job: PdfJob,
  certificate: ReturnType<typeof load_signing_certificate>
) {
  const hash = createHash("sha256").update(job.canonical_terms).digest("hex")
  if (
    hash !== job.content_hash ||
    job.freelancer_consent.content_hash !== hash ||
    job.client_consent.content_hash !== hash
  )
    throw new Error("Agreement and consent hashes differ")

  const snapshot = JSON.parse(job.canonical_terms)
  const document = await PDFDocument.create()
  document.setTitle(
    `Executed agreement v${snapshot.version} - ${snapshot.project_title}`
  )
  document.setAuthor("Milestone Tracker")
  const body = await document.embedFont(StandardFonts.Courier)
  const heading = await document.embedFont(StandardFonts.HelveticaBold)
  const primary = rgb(0.09, 0.16, 0.25)
  const accent = rgb(0.13, 0.37, 0.48)
  const pageSize: [number, number] = [595, 842]
  const margin = 48
  const bodySize = 10
  const characters = new Set(body.getCharacterSet())
  let page = document.addPage(pageSize)
  let y = 730

  function _new_page() {
    page = document.addPage(pageSize)
    y = 750
  }

  function _write(value: string) {
    const printable = value.replace(/[^\x20-\x7e\n]/gu, (character) => {
      const point = character.codePointAt(0)!
      return characters.has(point) && point >= 160
        ? character
        : `\\u{${point.toString(16).toUpperCase()}}`
    })
    const width = pageSize[0] - 2 * margin
    const measure = (text: string) => body.widthOfTextAtSize(text, bodySize)
    const lines = breakTextIntoLines(printable, [" "], width, measure).flatMap(
      (line) =>
        measure(line) <= width
          ? [line]
          : breakTextIntoLines(line, [""], width, measure)
    )
    for (const line of lines) {
      if (y < 62) _new_page()
      page.drawText(line, {
        x: margin,
        y,
        size: bodySize,
        font: body,
        color: primary,
      })
      y -= 15
    }
    y -= 8
  }

  function _section(label: string) {
    if (y < 95) _new_page()
    page.drawText(label, {
      x: margin,
      y,
      size: 13,
      font: heading,
      color: accent,
    })
    y -= 24
  }

  page.drawText("MILESTONE TRACKER", {
    x: margin,
    y: 790,
    size: 10,
    font: heading,
    color: accent,
  })
  page.drawText("Executed agreement", {
    x: margin,
    y: 755,
    size: 26,
    font: heading,
    color: primary,
  })
  _write(
    `${snapshot.project_title}\nVersion ${snapshot.version}\nAgreement ID ${job.id}\nExecuted ${job.executed_at}\nTerms SHA-256 ${hash}`
  )

  _section("Approval record")
  for (const consent of [job.freelancer_consent, job.client_consent]) {
    _write(
      `${consent.role === "client" ? "Client" : "Freelancer"}: ${consent.name}\nAccount ${consent.user_id}\nApproved ${consent.approved_at}\n${consent.consent_text}`
    )
  }
  _write(
    "The platform certificate attests to issuance of this approval record and agreement."
  )

  _section("Agreed terms")
  _write("The attachment contains the exact UTF-8 agreement snapshot.")
  _write(job.canonical_terms)
  await document.attach(
    Buffer.from(job.canonical_terms, "utf8"),
    "agreement_terms.json",
    {
      mimeType: "application/json",
    }
  )
  await document.attach(
    Buffer.from(
      JSON.stringify(
        {
          executed_at: job.executed_at,
          content_hash: hash,
          certificate_fingerprint: certificate.fingerprint,
          approvals: [job.freelancer_consent, job.client_consent],
        },
        null,
        2
      )
    ),
    "approval_record.json",
    { mimeType: "application/json" }
  )

  const pages = document.getPages()
  for (const [index, current] of pages.entries()) {
    current.drawLine({
      start: { x: margin, y: 44 },
      end: { x: pageSize[0] - margin, y: 44 },
      color: accent,
      thickness: 0.5,
    })
    current.drawText(
      `Agreement ${job.id}   |   Page ${index + 1} of ${pages.length}`,
      {
        x: margin,
        y: 29,
        size: 8,
        font: body,
        color: primary,
      }
    )
  }
  const signingTime = new Date()
  pdflibAddPlaceholder({
    pdfDoc: document,
    name: "Milestone Tracker",
    reason:
      "Platform issuance following authenticated approval by both parties",
    location: "",
    contactInfo: "",
    signingTime,
    signatureLength: 24_576,
  })
  const unsigned = await document.save({ useObjectStreams: false })
  return new SignPdf().sign(
    unsigned,
    new P12Signer(certificate.bytes, {
      passphrase: certificate.passphrase,
    }),
    signingTime
  )
}
