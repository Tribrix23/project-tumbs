BEGIN;

-- Add the two college facilities and refresh only the original seeded concept photos.
INSERT INTO public.school_buildings (code, name, category, location, description, photo_key, photo_is_concept)
VALUES
  ('BLDG-FCS', 'Faculty of Computer Studies', 'Academic', 'Main Campus',
    'Teaching spaces for computer science, information technology, and software engineering.',
    'school-management/buildings/587cd5c828a72896e54ed8dae8400db20743ca39cd59433695e9dee047f9c47d.webp', true),
  ('BLDG-RIC', 'Research and Innovation Center', 'Research', 'Main Campus',
    'Shared research labs and collaboration space for faculty and student project teams.',
    'school-management/buildings/f857eb6d6c4c7271d54fa2fecefcf8567de40642c85860f23de370cb448f1036.webp', true),
  ('BLDG-REW', 'Robotics and Engineering Workshops', 'Academic', 'Main Campus',
    'Engineering workshops for prototyping, fabrication, and robotics instruction.',
    'school-management/buildings/62cd42008adbaad6da673e694c41c2b83bebe3ecbd9a09f62194a1a4941de06e.webp', true),
  ('FAC-ATH', 'University Athletics Field', 'Athletics', 'Main Campus',
    'Outdoor field, running track, and covered spectator pavilion.',
    'school-management/buildings/bdfb38275fd07c26a63ffd1ee6d1a1edaf258221391b082adc0d773a6540eeae.webp', true),
  ('BLDG-HLA', 'College of Health & Liberal Arts Building', 'Academic', 'Main Campus',
    'Teaching spaces for Nursing, Psychology, and Communication, including health sciences labs and shared classrooms.',
    'school-management/buildings/3baac6d3aca99ed283762cb814833cd51e84ff3277c39e0b419fe5ce36cb6e94.webp', true),
  ('BLDG-EDU', 'College of Education Building', 'Academic', 'Main Campus',
    'Classrooms and practice-teaching spaces for education programs.',
    'school-management/buildings/7095cd10a81957a39f30d4dc8a1240cda5c168d3061ff4d3a41b7e11d1a18b59.webp', true)
ON CONFLICT (code) DO UPDATE
SET photo_key = EXCLUDED.photo_key
WHERE school_buildings.photo_is_concept
  AND school_buildings.photo_key = CASE EXCLUDED.code
    WHEN 'BLDG-FCS' THEN 'school-management/buildings/35ca70e6b4583ff679499585e928f1fc92dc15d01108e2880fe12fb19347f9ab.webp'
    WHEN 'BLDG-RIC' THEN 'school-management/buildings/541942731a0fc2ea72637ed62dfa1eee92320e12dffb3ea06e38055e67fd6e1e.webp'
    WHEN 'BLDG-REW' THEN 'school-management/buildings/83a57f6a7b4de4522e226246740edc18a04901301ffa898d653bd5a5566cdc5f.webp'
    WHEN 'FAC-ATH' THEN 'school-management/buildings/633e28b510e124640554ddfc1010337db6fd4314175b38e486e132153dee1a50.webp'
  END;

COMMIT;
