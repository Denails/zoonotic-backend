-- Reference rows from database-schema/v4/zoonotic_schema_v4.sql (seed section).
-- Run by ReferenceDataSeeder. Do not edit here; edit the schema and copy again.


INSERT INTO roles (name, description, created_at) VALUES
 ('administrator', 'Admin (CHO / CESU); manages all data, centers and diseases; creates Co-Admin accounts', NOW()),
 ('co_admin',      'Co-Admin: owner of one accredited center; adds nurse accounts; handles patient transfers', NOW()),
 ('nurse',         'Nurse of one center; registers patients, records cases and vaccinations', NOW()),
 ('patient',       'Patient web portal; sees the dates of upcoming vaccine doses or treatment', NOW());

INSERT INTO diseases (code, name, pathogen_type, is_predicted, in_study, is_custom, created_at) VALUES
 ('ANIMAL_BITE',  'Animal bite / rabies exposure', 'exposure',  TRUE,  TRUE, FALSE, NOW()),
 ('RABIES',       'Rabies',                        'viral',     FALSE, TRUE, FALSE, NOW()),
 ('LEPTOSPIROSIS','Leptospirosis',                 'bacterial', TRUE,  TRUE, FALSE, NOW()),
 ('SALMONELLOSIS','Salmonellosis',                 'bacterial', TRUE,  TRUE, FALSE, NOW());

INSERT INTO disease_icd_codes (disease_id, icd10_code, description) VALUES
 ((SELECT id FROM diseases WHERE code='ANIMAL_BITE'),  'T14.1', 'Open wound of unspecified body region (animal bite)'),
 ((SELECT id FROM diseases WHERE code='ANIMAL_BITE'),  'W53',   'Bitten by rat'),
 ((SELECT id FROM diseases WHERE code='ANIMAL_BITE'),  'W54',   'Bitten or struck by dog'),
 ((SELECT id FROM diseases WHERE code='ANIMAL_BITE'),  'W55',   'Bitten or struck by other mammals'),
 ((SELECT id FROM diseases WHERE code='RABIES'),       'A82',   'Rabies'),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'),'A27',   'Leptospirosis'),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'),'A02',   'Other salmonella infections');

-- Barangays as labelled in the CESU sheets (Appendix B.4 / B.5).
INSERT INTO barangays (name, short_name, created_at) VALUES
 ('Tinagacan','TINAGACAN',NOW()), ('Katangawan','KATANGAWAN',NOW()),
 ('Upper Labay','UPPER LABAY',NOW()), ('Batomelong','BATOMELONG',NOW()),
 ('Lagao','LAGAO',NOW()), ('Baluan','BALUAN',NOW()), ('Ligaya','LIGAYA',NOW()),
 ('Buayan','BUAYAN',NOW()), ('San Isidro','SAN ISIDRO',NOW()),
 ('City Heights','CITY HEIGHTS',NOW()), ('Conel','CONEL',NOW()),
 ('Mabuhay','MABUHAY',NOW()), ('Olympog','OLYMPOG',NOW()),
 ('Dadiangas West','WEST',NOW()), ('Dadiangas East','EAST',NOW()),
 ('Dadiangas North','NORTH',NOW()), ('Dadiangas South','SOUTH',NOW()),
 ('Bula','BULA',NOW()), ('Apopong','APOPONG',NOW()), ('Sinawal','SINAWAL',NOW()),
 ('Labangal','LABANGAL',NOW()), ('Calumpang','CALUMPANG',NOW()),
 ('Fatima','FATIMA',NOW()), ('San Jose','SAN JOSE',NOW()),
 ('Tambler','TAMBLER',NOW()), ('Siguel','SIGUEL',NOW());

INSERT INTO import_templates (name, template_type, file_format, granularity, column_mapping, created_at) VALUES
 ('FHSIS M2 Morbidity Consolidated (per barangay)', 'fhsis_m2_consolidated', 'xlsx', 'aggregate',
  JSON_OBJECT('row_key','ICD-10 Code','columns','one column per barangay','total_column','GENSAN'), NOW());

-- Sample puroks (Purok 1 to 6 in every barangay). Replace with the
-- barangay offices' real lists; no official list was found.
INSERT INTO puroks (barangay_id, name, is_sample, created_at)
SELECT b.id, CONCAT('Purok ', n.n), TRUE, NOW()
FROM barangays b
CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) n;

-- Exposure types (DOH Animal Bite and Rabies Management; WHO categories).
-- Rule: Category II on the head or neck is managed as Category III.
INSERT INTO exposure_types (code, label, base_category, rule_note, sort_order) VALUES
 ('bite', 'Bite', NULL, 'II if the skin was not broken, III if it was', 1),
 ('scratch', 'Scratch or abrasion', NULL, 'II without bleeding, III if it bled on its own', 2),
 ('nibble', 'Nibble on uncovered skin', 'II', NULL, 3),
 ('lick_broken', 'Lick on broken skin or a wound', 'III', NULL, 4),
 ('mucosa', 'Saliva on eyes, nose, mouth or genitals', 'III', NULL, 5),
 ('lick_intact', 'Lick on intact skin', 'I', NULL, 6),
 ('touch', 'Touched or fed the animal', 'I', NULL, 7),
 ('bat', 'Any contact with a bat', 'III', NULL, 8),
 ('carcass', 'Handled or butchered an infected carcass', 'III', NULL, 9),
 ('raw_meat', 'Ate raw meat of an infected animal', 'III', NULL, 10),
 ('patient_fluids', 'Bite, saliva splash or mouth-to-mouth from a rabies patient', 'III', NULL, 11),
 ('patient_casual', 'Casual contact with a rabies patient or shared utensils', 'I', NULL, 12),
 ('transplant', 'Organ or tissue transplant from an infected donor', 'III', NULL, 13),
 ('aerosol', 'Breathed in the virus (laboratory or bat cave)', 'III', NULL, 14);

-- Body regions of the 3D body model (site of wound).
INSERT INTO body_regions (code, label, side, zone, sort_order) VALUES
 ('head', 'Head (scalp)', 'center', 'head', 1),
 ('face', 'Face', 'center', 'head,face', 2),
 ('neck', 'Neck', 'center', 'head', 3),
 ('chest', 'Chest', 'center', NULL, 4),
 ('abdomen', 'Abdomen', 'center', NULL, 5),
 ('upperback', 'Upper back', 'center', NULL, 6),
 ('lowerback', 'Lower back', 'center', NULL, 7),
 ('genital', 'Genital area', 'center', 'genital', 8),
 ('buttocks', 'Buttocks', 'center', NULL, 9),
 ('shoulder_l', 'Left shoulder', 'left', NULL, 10),
 ('shoulder_r', 'Right shoulder', 'right', NULL, 11),
 ('upperarm_l', 'Left upper arm', 'left', NULL, 12),
 ('upperarm_r', 'Right upper arm', 'right', NULL, 13),
 ('forearm_l', 'Left forearm', 'left', NULL, 14),
 ('forearm_r', 'Right forearm', 'right', NULL, 15),
 ('hand_l', 'Left hand and fingers', 'left', 'hand', 16),
 ('hand_r', 'Right hand and fingers', 'right', 'hand', 17),
 ('thigh_l', 'Left thigh', 'left', NULL, 18),
 ('thigh_r', 'Right thigh', 'right', NULL, 19),
 ('knee_l', 'Left knee', 'left', NULL, 20),
 ('knee_r', 'Right knee', 'right', NULL, 21),
 ('leg_l', 'Left lower leg', 'left', NULL, 22),
 ('leg_r', 'Right lower leg', 'right', NULL, 23),
 ('foot_l', 'Left foot and toes', 'left', NULL, 24),
 ('foot_r', 'Right foot and toes', 'right', NULL, 25);

-- Medical history on the clerking sheet (immunocompromised -> IM schedule).
INSERT INTO medical_conditions (name, is_immunocompromising) VALUES
 ('HIV/AIDS', TRUE),
 ('Immunosuppressant agent', TRUE),
 ('Long-term steroid', TRUE),
 ('Chloroquine', TRUE),
 ('Treatment for malignancy', TRUE),
 ('Congenital immunodeficiency', TRUE);

-- Suggested animal sources (the CHO can move, add or remove them).
INSERT INTO animals (name, is_custom, created_at) VALUES
 ('Dog', FALSE, NOW()),
 ('Cat', FALSE, NOW()),
 ('Bat', FALSE, NOW()),
 ('Monkey', FALSE, NOW()),
 ('Cattle', FALSE, NOW()),
 ('Carabao', FALSE, NOW()),
 ('Goat', FALSE, NOW()),
 ('Pig', FALSE, NOW()),
 ('Horse', FALSE, NOW()),
 ('Rat', FALSE, NOW()),
 ('Mouse', FALSE, NOW()),
 ('Chicken', FALSE, NOW()),
 ('Duck', FALSE, NOW()),
 ('Turtle', FALSE, NOW()),
 ('Lizard', FALSE, NOW()),
 ('Snake', FALSE, NOW()),
 ('Frog', FALSE, NOW());
INSERT INTO disease_animals (disease_id, animal_id, placed_at) VALUES
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Dog'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Cat'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Bat'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Monkey'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Cattle'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Carabao'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Goat'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Pig'), NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM animals WHERE name='Horse'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Rat'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Mouse'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Dog'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Pig'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Cattle'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Carabao'), NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM animals WHERE name='Goat'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Chicken'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Duck'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Pig'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Cattle'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Turtle'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Lizard'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Snake'), NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM animals WHERE name='Frog'), NOW());

-- Symptoms of the 3 diseases in the study. Key signs weigh 2, others 1.
INSERT INTO symptoms (code, item_type, sort_order, is_custom) VALUES
 ('pain_or_tingling_at_the_bite_site', 'symptom', 1, FALSE),
 ('fear_of_water_hydrophobia', 'symptom', 2, FALSE),
 ('fear_of_air_drafts_aerophobia', 'symptom', 3, FALSE),
 ('excess_saliva', 'symptom', 4, FALSE),
 ('fever', 'symptom', 5, FALSE),
 ('headache', 'symptom', 6, FALSE),
 ('agitation_or_anxiety', 'symptom', 7, FALSE),
 ('confusion_or_hallucinations', 'symptom', 8, FALSE),
 ('difficulty_swallowing', 'symptom', 9, FALSE),
 ('muscle_spasms', 'symptom', 10, FALSE),
 ('paralysis', 'symptom', 11, FALSE),
 ('trouble_sleeping', 'symptom', 12, FALSE),
 ('nausea_or_vomiting', 'symptom', 13, FALSE),
 ('calf_muscle_pain', 'symptom', 14, FALSE),
 ('red_eyes_without_discharge', 'symptom', 15, FALSE),
 ('jaundice_yellow_eyes_or_skin', 'symptom', 16, FALSE),
 ('little_or_no_urine', 'symptom', 17, FALSE),
 ('chills', 'symptom', 18, FALSE),
 ('diarrhea', 'symptom', 19, FALSE),
 ('abdominal_pain', 'symptom', 20, FALSE),
 ('rash', 'symptom', 21, FALSE),
 ('cough_or_coughing_blood', 'symptom', 22, FALSE),
 ('bleeding', 'symptom', 23, FALSE),
 ('fever_for_3_days_or_more', 'symptom', 24, FALSE),
 ('rose_spots_on_the_trunk', 'symptom', 25, FALSE),
 ('constipation', 'symptom', 26, FALSE),
 ('loss_of_appetite', 'symptom', 27, FALSE),
 ('weakness', 'symptom', 28, FALSE),
 ('blood_in_stool', 'symptom', 29, FALSE);
INSERT INTO symptom_translations (symptom_id, locale, label) VALUES
 ((SELECT id FROM symptoms WHERE code='pain_or_tingling_at_the_bite_site'), 'en', 'Pain or tingling at the bite site'),
 ((SELECT id FROM symptoms WHERE code='fear_of_water_hydrophobia'), 'en', 'Fear of water (hydrophobia)'),
 ((SELECT id FROM symptoms WHERE code='fear_of_air_drafts_aerophobia'), 'en', 'Fear of air drafts (aerophobia)'),
 ((SELECT id FROM symptoms WHERE code='excess_saliva'), 'en', 'Excess saliva'),
 ((SELECT id FROM symptoms WHERE code='fever'), 'en', 'Fever'),
 ((SELECT id FROM symptoms WHERE code='headache'), 'en', 'Headache'),
 ((SELECT id FROM symptoms WHERE code='agitation_or_anxiety'), 'en', 'Agitation or anxiety'),
 ((SELECT id FROM symptoms WHERE code='confusion_or_hallucinations'), 'en', 'Confusion or hallucinations'),
 ((SELECT id FROM symptoms WHERE code='difficulty_swallowing'), 'en', 'Difficulty swallowing'),
 ((SELECT id FROM symptoms WHERE code='muscle_spasms'), 'en', 'Muscle spasms'),
 ((SELECT id FROM symptoms WHERE code='paralysis'), 'en', 'Paralysis'),
 ((SELECT id FROM symptoms WHERE code='trouble_sleeping'), 'en', 'Trouble sleeping'),
 ((SELECT id FROM symptoms WHERE code='nausea_or_vomiting'), 'en', 'Nausea or vomiting'),
 ((SELECT id FROM symptoms WHERE code='calf_muscle_pain'), 'en', 'Calf muscle pain'),
 ((SELECT id FROM symptoms WHERE code='red_eyes_without_discharge'), 'en', 'Red eyes without discharge'),
 ((SELECT id FROM symptoms WHERE code='jaundice_yellow_eyes_or_skin'), 'en', 'Jaundice (yellow eyes or skin)'),
 ((SELECT id FROM symptoms WHERE code='little_or_no_urine'), 'en', 'Little or no urine'),
 ((SELECT id FROM symptoms WHERE code='chills'), 'en', 'Chills'),
 ((SELECT id FROM symptoms WHERE code='diarrhea'), 'en', 'Diarrhea'),
 ((SELECT id FROM symptoms WHERE code='abdominal_pain'), 'en', 'Abdominal pain'),
 ((SELECT id FROM symptoms WHERE code='rash'), 'en', 'Rash'),
 ((SELECT id FROM symptoms WHERE code='cough_or_coughing_blood'), 'en', 'Cough or coughing blood'),
 ((SELECT id FROM symptoms WHERE code='bleeding'), 'en', 'Bleeding'),
 ((SELECT id FROM symptoms WHERE code='fever_for_3_days_or_more'), 'en', 'Fever for 3 days or more'),
 ((SELECT id FROM symptoms WHERE code='rose_spots_on_the_trunk'), 'en', 'Rose spots on the trunk'),
 ((SELECT id FROM symptoms WHERE code='constipation'), 'en', 'Constipation'),
 ((SELECT id FROM symptoms WHERE code='loss_of_appetite'), 'en', 'Loss of appetite'),
 ((SELECT id FROM symptoms WHERE code='weakness'), 'en', 'Weakness'),
 ((SELECT id FROM symptoms WHERE code='blood_in_stool'), 'en', 'Blood in stool');
INSERT INTO disease_symptoms (disease_id, symptom_id, weight, is_key_sign) VALUES
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='pain_or_tingling_at_the_bite_site'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='fear_of_water_hydrophobia'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='fear_of_air_drafts_aerophobia'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='excess_saliva'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='fever'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='headache'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='agitation_or_anxiety'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='confusion_or_hallucinations'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='difficulty_swallowing'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='muscle_spasms'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='paralysis'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='trouble_sleeping'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='RABIES'), (SELECT id FROM symptoms WHERE code='nausea_or_vomiting'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='calf_muscle_pain'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='red_eyes_without_discharge'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='jaundice_yellow_eyes_or_skin'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='little_or_no_urine'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='fever'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='headache'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='chills'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='nausea_or_vomiting'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='diarrhea'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='abdominal_pain'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='rash'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='cough_or_coughing_blood'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), (SELECT id FROM symptoms WHERE code='bleeding'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='fever_for_3_days_or_more'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='abdominal_pain'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='diarrhea'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='rose_spots_on_the_trunk'), 2.00, TRUE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='fever'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='constipation'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='nausea_or_vomiting'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='headache'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='loss_of_appetite'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='weakness'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='chills'), 1.00, FALSE),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), (SELECT id FROM symptoms WHERE code='blood_in_stool'), 1.00, FALSE);

-- Official risk levels (v4): the class with the highest probability.
-- min_value / max_value are not used by the 'model' method; the rows keep the colors.
INSERT INTO risk_thresholds (disease_id, view_type, method, risk_level, min_value, max_value, color_hex, basis, updated_at)
SELECT d.id, 'predictive', 'model', t.lvl, t.lo, t.hi, t.color, 'Class with the highest XGBoost softmax probability; alert when P(high) >= theta', NOW()
FROM diseases d
CROSS JOIN (SELECT 'low' AS lvl, 0.0000 AS lo, 0.3300 AS hi, '#F6E08F' AS color
            UNION ALL SELECT 'moderate', 0.3300, 0.6600, '#F08A24'
            UNION ALL SELECT 'high', 0.6600, NULL, '#C62828') t
WHERE d.is_predicted = TRUE;

-- Disease details shown in the Zoonotic Diseases module.
UPDATE diseases SET causative_agent='Virus (Lyssavirus)', transmission='Saliva of an infected animal through a bite, scratch or lick on broken skin or mucosa.', description='Almost always fatal once symptoms start. Preventable with wound washing, vaccine and RIG.' WHERE code='RABIES';
UPDATE diseases SET causative_agent='Bacteria (Leptospira)', transmission='Urine of infected animals (mostly rats) in flood water, soil or mud entering cuts or mucosa.', description='Peaks after floods and in the rainy season.' WHERE code='LEPTOSPIROSIS';
UPDATE diseases SET causative_agent='Bacteria (Salmonella)', transmission='Food or water contaminated with feces; contact with poultry, pigs or reptiles.', description='Includes typhoid fever and Salmonella gastroenteritis.' WHERE code='SALMONELLOSIS';

-- Severity rules and their basis.
INSERT INTO disease_severity_rules (disease_id, reference_source, mild_rule, moderate_rule, severe_rule, updated_at) VALUES
 ((SELECT id FROM diseases WHERE code='RABIES'), 'WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program', 'Early (prodromal) sign that is also seen in many other illnesses.', 'Change in behaviour or sleep that can start before the classic signs.', 'Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.', NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), 'Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH', 'Mild leptospirosis: can be treated as an outpatient with doxycycline.', 'Moderate: needs close follow-up and may need admission.', 'Severe leptospirosis (jaundice, kidney, lung or bleeding signs). Admit or refer to a hospital.', NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), 'DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023)', 'Can usually be managed at home with fluids and follow-up.', 'Typical enteric fever picture. Needs a doctor and possibly a culture.', 'Danger sign of a complication (bleeding, perforation, toxic state). Refer to a hospital.', NOW());

-- Severity of each symptom, with its basis.
UPDATE disease_symptoms SET severity='mild', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Early (prodromal) sign that is also seen in many other illnesses.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='pain_or_tingling_at_the_bite_site');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='fear_of_water_hydrophobia');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='fear_of_air_drafts_aerophobia');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='excess_saliva');
UPDATE disease_symptoms SET severity='mild', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Early (prodromal) sign that is also seen in many other illnesses.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='fever');
UPDATE disease_symptoms SET severity='mild', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Early (prodromal) sign that is also seen in many other illnesses.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='headache');
UPDATE disease_symptoms SET severity='moderate', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Change in behaviour or sleep that can start before the classic signs.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='agitation_or_anxiety');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='confusion_or_hallucinations');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='difficulty_swallowing');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='muscle_spasms');
UPDATE disease_symptoms SET severity='severe', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='paralysis');
UPDATE disease_symptoms SET severity='moderate', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Change in behaviour or sleep that can start before the classic signs.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='trouble_sleeping');
UPDATE disease_symptoms SET severity='mild', severity_basis='WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program. Early (prodromal) sign that is also seen in many other illnesses.' WHERE disease_id=(SELECT id FROM diseases WHERE code='RABIES') AND symptom_id=(SELECT id FROM symptoms WHERE code='nausea_or_vomiting');
UPDATE disease_symptoms SET severity='mild', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Mild leptospirosis: can be treated as an outpatient with doxycycline.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='calf_muscle_pain');
UPDATE disease_symptoms SET severity='moderate', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Moderate: needs close follow-up and may need admission.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='red_eyes_without_discharge');
UPDATE disease_symptoms SET severity='severe', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Severe leptospirosis (jaundice, kidney, lung or bleeding signs). Admit or refer to a hospital.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='jaundice_yellow_eyes_or_skin');
UPDATE disease_symptoms SET severity='severe', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Severe leptospirosis (jaundice, kidney, lung or bleeding signs). Admit or refer to a hospital.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='little_or_no_urine');
UPDATE disease_symptoms SET severity='mild', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Mild leptospirosis: can be treated as an outpatient with doxycycline.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='fever');
UPDATE disease_symptoms SET severity='mild', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Mild leptospirosis: can be treated as an outpatient with doxycycline.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='headache');
UPDATE disease_symptoms SET severity='mild', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Mild leptospirosis: can be treated as an outpatient with doxycycline.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='chills');
UPDATE disease_symptoms SET severity='moderate', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Moderate: needs close follow-up and may need admission.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='nausea_or_vomiting');
UPDATE disease_symptoms SET severity='moderate', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Moderate: needs close follow-up and may need admission.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='diarrhea');
UPDATE disease_symptoms SET severity='moderate', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Moderate: needs close follow-up and may need admission.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='abdominal_pain');
UPDATE disease_symptoms SET severity='mild', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Mild leptospirosis: can be treated as an outpatient with doxycycline.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='rash');
UPDATE disease_symptoms SET severity='severe', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Severe leptospirosis (jaundice, kidney, lung or bleeding signs). Admit or refer to a hospital.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='cough_or_coughing_blood');
UPDATE disease_symptoms SET severity='severe', severity_basis='Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH. Severe leptospirosis (jaundice, kidney, lung or bleeding signs). Admit or refer to a hospital.' WHERE disease_id=(SELECT id FROM diseases WHERE code='LEPTOSPIROSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='bleeding');
UPDATE disease_symptoms SET severity='moderate', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Typical enteric fever picture. Needs a doctor and possibly a culture.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='fever_for_3_days_or_more');
UPDATE disease_symptoms SET severity='moderate', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Typical enteric fever picture. Needs a doctor and possibly a culture.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='abdominal_pain');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='diarrhea');
UPDATE disease_symptoms SET severity='moderate', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Typical enteric fever picture. Needs a doctor and possibly a culture.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='rose_spots_on_the_trunk');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='fever');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='constipation');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='nausea_or_vomiting');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='headache');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='loss_of_appetite');
UPDATE disease_symptoms SET severity='moderate', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Typical enteric fever picture. Needs a doctor and possibly a culture.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='weakness');
UPDATE disease_symptoms SET severity='mild', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Can usually be managed at home with fluids and follow-up.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='chills');
UPDATE disease_symptoms SET severity='severe', severity_basis='DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023). Danger sign of a complication (bleeding, perforation, toxic state). Refer to a hospital.' WHERE disease_id=(SELECT id FROM diseases WHERE code='SALMONELLOSIS') AND symptom_id=(SELECT id FROM symptoms WHERE code='blood_in_stool');

-- Vaccines and medicines per disease.
INSERT INTO disease_vaccines (disease_id, name, kind, route_dose, schedule_days, notes, sort_order, created_at) VALUES
 ((SELECT id FROM diseases WHERE code='RABIES'), 'PVRV', 'vaccine', 'ID 0.1 ml per site, 2 sites / IM 0.5 ml', '0, 3, 7, 28 (ID) or 0, 3, 7, 14, 28 (IM)', 'Purified Vero cell rabies vaccine.', 1, NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), 'PCECV', 'vaccine', 'ID 0.1 ml per site, 2 sites / IM 1.0 ml', '0, 3, 7, 28 (ID) or 0, 3, 7, 14, 28 (IM)', 'Purified chick embryo cell vaccine.', 2, NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), 'HRIG', 'immune_globulin', 'Infiltrate the wound', '0 (up to Day 7)', '20 IU/kg. Category III only.', 3, NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), 'ERIG', 'immune_globulin', 'Infiltrate the wound', '0 (up to Day 7)', '40 IU/kg. Skin test first. Category III only.', 4, NOW()),
 ((SELECT id FROM diseases WHERE code='RABIES'), 'Td', 'vaccine', 'IM 0.5 ml', '0', 'Tetanus-diphtheria. Animal bites are tetanus-prone.', 5, NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), 'Doxycycline (treatment)', 'medicine', 'By mouth, 100 mg twice a day', '0 to 6', 'For mild cases, 7 days. Not for pregnant women or children under 8.', 1, NOW()),
 ((SELECT id FROM diseases WHERE code='LEPTOSPIROSIS'), 'Doxycycline (prophylaxis)', 'medicine', 'By mouth, 200 mg', '0', 'Single dose within 24 to 72 hours after wading in flood water (low-risk exposure).', 2, NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), 'Oral rehydration solution', 'medicine', 'By mouth', '0 onward', 'For diarrhea and vomiting.', 1, NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), 'Antibiotic as prescribed', 'medicine', 'By mouth', '0 to 6', 'Azithromycin or another antibiotic chosen by the doctor.', 2, NOW()),
 ((SELECT id FROM diseases WHERE code='SALMONELLOSIS'), 'Typhoid conjugate vaccine', 'vaccine', 'IM 0.5 ml', '0', 'Prevention for people at risk. Not a treatment.', 3, NOW());

-- Rabies dose days (DOH). Day 0 = first dose.
INSERT INTO rabies_regimens (code, label, day_offsets, basis, updated_at) VALUES
 ('pep_id',  'PEP (Post-Exposure Prophylaxis), intradermal', '0,3,7,28', 'DOH Animal Bite and Rabies Management: updated TRC-ID', NOW()),
 ('pep_im',  'PEP (Post-Exposure Prophylaxis), intramuscular (immunocompromised)', '0,3,7,14,28', 'DOH: Essen IM schedule', NOW()),
 ('booster', 'Booster for a previously vaccinated patient', '0,3', 'DOH: Day 0 and Day 3, no RIG', NOW()),
 ('prep',    'PrEP (Pre-Exposure Prophylaxis)', '0,7,21', 'DOH / WHO', NOW());

