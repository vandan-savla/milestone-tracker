import Image from "next/image"

export function AuthCover() {
  return (
    <aside className="auth-cover" aria-label="About Milestone">
      <Image
        src="/ridgeline.webp"
        alt=""
        fill
        preload
        sizes="(min-width: 900px) 51vw, 100vw"
        className="object-cover"
      />
      <div className="cover-shade" />
      <div className="cover-heading">
        <span className="cover-line" />
        <p>
          From brief
          <br />
          to delivery<span>.</span>
        </p>
        <div className="cover-caption">
          Agreements, milestones and client approvals in one workspace.
        </div>
      </div>
    </aside>
  )
}
