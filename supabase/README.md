# Player gallery: online setup

Without these steps the gallery runs as a demo on one device. With them, players see and vote on each other's posts.

1. Create a project at [supabase.com](https://supabase.com).
2. In the dashboard, turn on **anonymous sign-ins** under the authentication providers. Players never type a name, email or password.
3. Open the **SQL editor**, paste all of `gallery.sql`, and run it.
4. Copy the project URL and the **publishable (anon)** key into a file named `.env.local` in the repository root, then build. Never use the secret or `service_role` key: anything in the game can be read by players.

   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_KEY=your-publishable-key
   ```

5. Make yourself the moderator: open the gallery once in the game, note the name after "You are", then run this in the SQL editor. A **Review** tab appears the next time you open the gallery.

   ```sql
   update gallery.players set moderator = true where name = 'Rusty Wrench 123';
   ```

   Names are random and can repeat, so check that it says one row was updated. If more were, set the others back to `false` using their `id`.

## How it works

- A post is a before and an after picture, the level and its stars. There is no typing anywhere, so there is no chat or free text to police.
- New posts wait in **Review** until a moderator approves them. To let posts appear straight away: `update gallery.settings set review_first = false;`
- One vote per player per post, and none for your own.
- Players can report a post or block a player. After 3 reports a post goes back to **Review**.
- 5 posts a day per player. Both limits are columns in `gallery.settings`.
- The app can only call the `gallery_*` functions. Tables are closed to it, and pictures can't be swapped once posted.
- A player is tied to the install. Deleting the app or changing phones starts a new player.

## Before the store release

- Apple and Google both require a published way to contact you, and Google requires players to accept terms. The game shows posting rules before the first post, but it still needs a contact address and a link to terms and a privacy policy.
- If the game's audience includes children, Google also requires an online safety reminder and controls for adults over social features.
- Turn on CAPTCHA protection in Supabase. One person can otherwise make many anonymous players and vote more than once. The game does not send a CAPTCHA token yet.
- The free plan pauses a project after a week without use.
