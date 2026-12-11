BEGIN;

CREATE TABLE IF NOT EXISTS public.school_buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text UNIQUE NOT NULL,
  location text,
  is_active boolean NOT NULL DEFAULT true
);

ALTER TABLE public.school_buildings
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Academic'
    CHECK (category IN ('Academic', 'Research', 'Athletics', 'Administration', 'Student services', 'Other')),
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS photo_key text
    CHECK (photo_key ~ '^school-management/buildings/[a-z0-9-]+[.](jpg|png|webp)$'),
  ADD COLUMN IF NOT EXISTS photo_is_concept boolean NOT NULL DEFAULT false;

INSERT INTO public.school_buildings (code, name, category, location, description, photo_key, photo_is_concept)
SELECT code, name, category, 'Main Campus', description, 'school-management/buildings/' || image, concept
FROM (VALUES
  ('BLDG-ADM', 'Main Administration Building', 'Administration',
    'Main entrance, administrative offices, and university services.',
    '04818e4c549abe2d6e2b2364fa6637d9b635959d716a64212bd4ae48724b1412.webp', false),
  ('BLDG-FCS', 'Faculty of Computer Studies', 'Academic',
    'Teaching spaces for computer science, information technology, and software engineering.',
    '35ca70e6b4583ff679499585e928f1fc92dc15d01108e2880fe12fb19347f9ab.webp', true),
  ('BLDG-RIC', 'Research and Innovation Center', 'Research',
    'Shared research labs and collaboration space for faculty and student project teams.',
    '541942731a0fc2ea72637ed62dfa1eee92320e12dffb3ea06e38055e67fd6e1e.webp', true),
  ('BLDG-REW', 'Robotics and Engineering Workshops', 'Academic',
    'Engineering workshops for prototyping, fabrication, and robotics instruction.',
    '83a57f6a7b4de4522e226246740edc18a04901301ffa898d653bd5a5566cdc5f.webp', true),
  ('FAC-ATH', 'University Athletics Field', 'Athletics',
    'Outdoor field, running track, and covered spectator pavilion.',
    '633e28b510e124640554ddfc1010337db6fd4314175b38e486e132153dee1a50.webp', true)
) AS facilities(code, name, category, description, image, concept)
ON CONFLICT (code) DO NOTHING;

REVOKE ALL ON public.school_buildings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.school_buildings TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
