# StudyNest

A cozy 3D study room where up to 4 students can hang out, study at the desk,
watch TV, and chat

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

## Play solo or with friends

The app starts in solo mode. To play together, create a room and share its
6-character code, or enter a code to join someone else's room. Custom rooms use
Supabase Realtime and allow up to 4 connected players. Rooms are temporary and
close when everyone leaves; anyone with the code can join.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel to enable custom
rooms, then redeploy. `VITE_SUPABASE_ROOM` is an optional channel namespace
prefix; it defaults to `studynest-room-01`. The public anon key is intended for
browser use; never use a Supabase service-role key here.

## Controls

| Action | How |
|---|---|
| Walk | Click the floor, or WASD / arrow keys |
| Study | **Study** button → sit at a free desk chair |
| Watch TV | **Watch TV** button → sit on the sofa (the TV only plays while someone watches) |
| Chat | Send messages in the room chat (appears when 2+ people are connected) |

## Project structure

```
index.html            page markup (HUD + avatar picker)
src/
  main.js             wires everything together + main loop
  config.js           constants: seats, bounds, avatar shapes, key mapping
  scene.js            renderer, camera, lights, drawing helpers
  room.js             furniture and walls
  avatar.js           Avatar class (mesh, movement, name tag, chat bubble)
  multiplayer.js      Network class – the ONLY file that knows about the backend
  ui.js               picker, buttons, chat bar, player list
  style.css           styling
```

## Multiplayer

Hosted deployments use Supabase Realtime for player presence and chat.
`src/multiplayer.js` also preserves the live Claude artifact room and falls back
to solo mode when no Supabase credentials are configured.

### Set up Supabase

1. Create a free Supabase project.
2. Open **Project Settings → API** and copy the project URL and anon/publishable key.
3. In Vercel, open **Project → Settings → Environment Variables** and add:

```text
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
VITE_SUPABASE_ROOM=studynest-room-01
```

4. Redeploy the project. Supabase Broadcast and Presence do not require a custom
   table or SQL migration for this implementation.

For local development, copy `.env.example` to `.env.local` and fill in the values.

## Roadmap

- Spotify linked
- First-person view
- Face cam + voice chat
- Themes (winter, fall, summer, rain, sunny)
- Different room types, more people per room

## Tech

three.js 0.128, Vite. No external 3D assets – all furniture is built from boxes in code.

## AI disclosure

Built with help from Claude (Anthropic), which generated the initial code from the
project design. The team reviewed and understands the code.
