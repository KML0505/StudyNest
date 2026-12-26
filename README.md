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

## Controls

| Action | How |
|---|---|
| Walk | Click the floor, or WASD / arrow keys |
| Study | **Study** button → sit at a free desk chair |
| Watch TV | **Watch TV** button → sit on the sofa (the TV only plays while someone watches) |
| Chat | Send messages in the room chat (appears when 2+ people are connected) |
