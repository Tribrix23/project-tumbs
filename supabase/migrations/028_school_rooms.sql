BEGIN;

CREATE TABLE IF NOT EXISTS public.school_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES public.school_buildings(id),
  name text NOT NULL,
  code text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Classroom', 'Laboratory', 'Office', 'Event venue', 'Other')),
  capacity integer CHECK (capacity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (building_id, code)
);

INSERT INTO public.school_buildings (code, name, location)
VALUES ('BLDG-BA', 'College of Business & Architecture Building', 'Main Campus')
ON CONFLICT (code) DO NOTHING;

-- Room codes and names are starter data. Capacity can be entered after verification.
WITH seed (building_code, room_code, room_name, room_kind) AS (VALUES
  ('BLDG-ADM', 'ADM-101', 'Admissions and Records Office', 'Office'),
  ('BLDG-ADM', 'ADM-102', 'Student Services Office', 'Office'),
  ('BLDG-ADM', 'ADM-201', 'Administration Conference Room', 'Office'),
  ('BLDG-FCS', 'FCS-101', 'Computer Science Programming Lab', 'Laboratory'),
  ('BLDG-FCS', 'FCS-102', 'Information Technology Systems Lab', 'Laboratory'),
  ('BLDG-FCS', 'FCS-103', 'Cybersecurity and Networking Lab', 'Laboratory'),
  ('BLDG-FCS', 'FCS-201', 'Software Engineering Project Studio', 'Laboratory'),
  ('BLDG-RIC', 'RIC-101', 'Data Science and Artificial Intelligence Lab', 'Laboratory'),
  ('BLDG-RIC', 'RIC-102', 'Research and Prototyping Lab', 'Laboratory'),
  ('BLDG-RIC', 'RIC-201', 'Research Seminar Room', 'Classroom'),
  ('BLDG-REW', 'REW-101', 'Computer Engineering and Robotics Lab', 'Laboratory'),
  ('BLDG-REW', 'REW-102', 'Civil Engineering Materials and Surveying Lab', 'Laboratory'),
  ('BLDG-REW', 'REW-103', 'Fabrication Workshop', 'Laboratory'),
  ('BLDG-HLA', 'HLA-101', 'Nursing Skills and Simulation Lab', 'Laboratory'),
  ('BLDG-HLA', 'HLA-102', 'Psychology and Behavior Lab', 'Laboratory'),
  ('BLDG-HLA', 'HLA-201', 'Communication and Media Studio', 'Laboratory'),
  ('BLDG-HLA', 'HLA-202', 'Liberal Arts Classroom', 'Classroom'),
  ('BLDG-BA', 'BA-101', 'Accountancy Classroom', 'Classroom'),
  ('BLDG-BA', 'BA-102', 'Business Administration Classroom', 'Classroom'),
  ('BLDG-BA', 'BA-103', 'Innovation and Entrepreneurship Studio', 'Classroom'),
  ('BLDG-BA', 'BA-201', 'Architecture Design Studio', 'Classroom'),
  ('BLDG-BA', 'BA-202', 'Architecture Model-Making Lab', 'Laboratory'),
  ('BLDG-EDU', 'EDU-101', 'English Teaching Methods Classroom', 'Classroom'),
  ('BLDG-EDU', 'EDU-102', 'Mathematics Teaching Methods Classroom', 'Classroom'),
  ('BLDG-EDU', 'EDU-103', 'Science Teaching Methods Lab', 'Laboratory'),
  ('BLDG-EDU', 'EDU-104', 'Filipino Teaching Methods Classroom', 'Classroom'),
  ('BLDG-EDU', 'EDU-105', 'Social Studies Teaching Methods Classroom', 'Classroom'),
  ('BLDG-EDU', 'EDU-201', 'Elementary Education Practice Classroom', 'Classroom'),
  ('BLDG-EDU', 'EDU-202', 'Music, Arts, Physical Education and Health Teaching Studio', 'Classroom'),
  ('BLDG-EDU', 'EDU-203', 'Teaching Demonstration and Educational Technology Lab', 'Laboratory'),
  ('FAC-ATH', 'ATH-101', 'Athletics Equipment Room', 'Other'),
  ('FAC-ATH', 'ATH-102', 'Athletics Field and Running Track', 'Event venue'),
  ('FAC-ATH', 'ATH-103', 'Covered Spectator Pavilion', 'Event venue')
)
INSERT INTO public.school_rooms (building_id, code, name, kind)
SELECT b.id, s.room_code, s.room_name, s.room_kind
FROM seed AS s
LEFT JOIN public.school_buildings AS b ON b.code = s.building_code
ON CONFLICT (building_id, code) DO NOTHING;

REVOKE ALL ON public.school_rooms FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.school_rooms TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
