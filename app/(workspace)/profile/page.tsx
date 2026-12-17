import { PageHeading } from "@/components/page_heading/page_heading"
import { ProfileForm } from "@/components/profile_form/profile_form"
import { ensure_profile } from "@/server/services/profiles/profiles"
import { verified_session } from "@/server/services/auth/session"
export const metadata = { title: "Profile" }
export default async function ProfilePage() {
  const { client, user } = await verified_session()
  const profile = await ensure_profile(client, user)
  return (
    <div className="page-stack">
      <PageHeading title="Profile" />
      <ProfileForm profile={profile} email={user.email ?? ""} />
    </div>
  )
}
