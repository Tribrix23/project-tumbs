BEGIN;

UPDATE public.school_buildings
SET photo_key = 'school-management/buildings/5432e4ddb90293b8405932071f51f61b7ed1be33f8b43d81df567c444e459bea.webp',
    photo_is_concept = true,
    description = COALESCE(description, 'Classrooms for Accountancy, Business Administration, and Entrepreneurship, plus architecture design studios and model-making space.')
WHERE code = 'BLDG-BA' AND photo_key IS NULL;

COMMIT;
