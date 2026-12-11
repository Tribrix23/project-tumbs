BEGIN;

-- Replace only photos still pointing at the previous concept series.
UPDATE public.school_buildings AS building
SET photo_key = replacements.new_key
FROM (VALUES
    ('BLDG-FCS',
      'school-management/buildings/587cd5c828a72896e54ed8dae8400db20743ca39cd59433695e9dee047f9c47d.webp',
      'school-management/buildings/96635b2774803cfead7778d9b801a438056341ee997eac72dfd5e72e745b9209.webp'),
    ('BLDG-RIC',
      'school-management/buildings/f857eb6d6c4c7271d54fa2fecefcf8567de40642c85860f23de370cb448f1036.webp',
      'school-management/buildings/0f79c572f9c20e01d5d8b4a4721c451e15a17f4d65c05116c23f95e8af531332.webp'),
    ('BLDG-REW',
      'school-management/buildings/62cd42008adbaad6da673e694c41c2b83bebe3ecbd9a09f62194a1a4941de06e.webp',
      'school-management/buildings/268152022f522acd8c094f3c758c7a06b46ae77fe2eb9b8ba5f310505c9d6ba3.webp'),
    ('FAC-ATH',
      'school-management/buildings/bdfb38275fd07c26a63ffd1ee6d1a1edaf258221391b082adc0d773a6540eeae.webp',
      'school-management/buildings/21170d17764a455f0aca3647314aad6f3e0e025610c3fe92df7692e2775998a2.webp'),
    ('BLDG-HLA',
      'school-management/buildings/3baac6d3aca99ed283762cb814833cd51e84ff3277c39e0b419fe5ce36cb6e94.webp',
      'school-management/buildings/45774fb2ebd351ed57167beb8a57c5da376ff9bfd6caa9f68cadce353db41d28.webp'),
    ('BLDG-EDU',
      'school-management/buildings/7095cd10a81957a39f30d4dc8a1240cda5c168d3061ff4d3a41b7e11d1a18b59.webp',
      'school-management/buildings/b3a0bde192d8adc6d22cb6715ea100e2711b2349d052a442fd7d295aa981860e.webp')
) AS replacements(code, previous_key, new_key)
WHERE building.code = replacements.code
  AND building.photo_is_concept
  AND building.photo_key = replacements.previous_key;

COMMIT;
