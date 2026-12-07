<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Account isolation
- Private queries must filter by the signed-in owner and include the user ID in their cache keys; published quiz access is intentionally public and must not populate a teacher workspace.
- Teacher and student cards are stored as one row per account in their respective tables, with roles stored separately; never create one table per user.
- Submission ownership must come from a server-validated bearer token, never from a submitted user ID or an unverified email; guests have null ownership.

## Quiz organization
- Store quiz labels in the quiz's text-array field and derive suggestions from owner-scoped quiz queries; this reuses quiz access rules without a separate label ownership model.

## Introductory quiz materials
- Keep introductory media metadata and its visibility switch on the quiz, store files in owner-prefixed private storage, and sign student URLs only after checking publication, enabled visibility, attachment membership and the quiz owner's path; this preserves teacher isolation and prevents access to hidden or unrelated files.

## Central administration
- Grant the central `admin` role only by explicit account assignment in `user_roles` (never through public registration), resolve administrator username sign-in server-side via `admin_login_aliases`, and keep teacher class queries scoped to `teacher_id = auth.uid()` while giving administrators a separate `/admin` workspace.
