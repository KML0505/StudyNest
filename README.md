# StudyNest

A cozy 3D study room where up to 4 users can hang out, study, listen to music, or watch TV. 

## Run it

```bash
npm install
npm run dev  
npm run build    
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

Movement and chat use transient Realtime Broadcast messages; Presence is used
for the connected-player roster, not movement or chat history. Chat is not
stored and will not survive disconnects. Room channels are public, so a room
code is not an authorization boundary. The four-player limit is checked by
clients and is not an atomic server-side capacity guarantee.

## Controls

| Action | How |
|---|---|
| Walk | Click the floor, or WASD / arrow keys |
| Study | **Study** button → sit at a free desk chair |
| Watch TV | **Watch TV** button → sit on the sofa, then click the TV to search or play a video |
| Chat | Focus the lower-left chat bar to expand it and see room history |

The Music panel offers Lofi Beats, Deep Focus, and Peaceful Piano, with an in-room
volume control. TV search runs on the screen and plays selected results there. To
enable TV search, set `VITE_YOUTUBE_API_KEY` in your environment to a YouTube Data
API key restricted to the YouTube Data API and your app's allowed referrers.

The TV stays black until you start watching; while open, it shows a slow aurora
animation behind the search controls.
