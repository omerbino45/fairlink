-- A stall that has the app open sees its spot on the map at once, like everything else the producer does.
-- The same reading rules hold for live updates: a stall is told only about its own spot.
alter publication supabase_realtime add table app.map_assignments;
