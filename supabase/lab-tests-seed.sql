-- ============================================================================
-- Lab test catalog seed — common tests for a Ugandan clinic/hospital lab.
--
-- Run in the Supabase SQL editor (or `psql`). It auto-detects the first
-- organization; if you run multiple organizations, edit the `org_id` line
-- inside the DO block to target the right one.
--
-- Safe to re-run: conflicts on (organization_id, code) update the test
-- details in place instead of duplicating.
-- ============================================================================

do $$
declare
  org_id uuid;
begin
  select id into org_id from public.organizations order by created_at limit 1;
  if org_id is null then
    raise exception 'No organization found — create the clinic organization first.';
  end if;

  insert into public.lab_tests
    (organization_id, code, name, description, specimen_type, default_unit, reference_range_text, price, currency_code, is_active)
  values
    -- ------------------------- Hematology -------------------------
    (org_id, 'FBC',        'Full blood count',                 'CBC with differential',            'Whole blood (EDTA)',   NULL,          'Hb 12–16 g/dL',        15000, 'UGX', true),
    (org_id, 'ESR',        'Erythrocyte sedimentation rate',   'Inflammation marker',              'Whole blood (EDTA)',   'mm/hr',       '0–20',                 5000,  'UGX', true),
    (org_id, 'PTINR',      'Prothrombin time / INR',           'Coagulation screen',               'Whole blood (citrate)','sec / ratio', 'INR 0.8–1.2',         12000, 'UGX', true),
    (org_id, 'APTT',       'Activated partial thromboplastin time', 'Coagulation',                 'Whole blood (citrate)','sec',          '25–35',                12000, 'UGX', true),
    (org_id, 'RETIC',      'Reticulocyte count',               NULL,                              'Whole blood (EDTA)',   '%',           '0.5–2.5',             8000,  'UGX', true),
    (org_id, 'BLOODGRP',   'Blood group & Rh',                 NULL,                              'Whole blood (EDTA)',   NULL,          'A/B/AB/O ±',          5000,  'UGX', true),
    (org_id, 'SICKLE',     'Sickle cell screen',               NULL,                              'Whole blood (EDTA)',   NULL,          'Negative',            8000,  'UGX', true),
    (org_id, 'G6PD',       'G6PD enzyme assay',                'Before oxidant drugs',             'Whole blood (EDTA)',   'U/g Hb',      'varies',              25000, 'UGX', true),
    (org_id, 'MPS',        'Malaria blood film',               'Thick & thin film',                'Whole blood',          'parasites/µL', 'Negative',           7000,  'UGX', true),
    (org_id, 'MPCR',       'Malaria PCR',                      'Species confirmation',             'Whole blood (EDTA)',   NULL,          'Negative',            40000, 'UGX', true),

    -- ------------------------- Chemistry -------------------------
    (org_id, 'RBS',        'Random blood sugar',               NULL,                              'Capillary / venous',   'mmol/L',      '3.9–5.5',             3000,  'UGX', true),
    (org_id, 'FBS',        'Fasting blood glucose',            '8–12 h fast required',             'Venous plasma',        'mmol/L',      '3.9–5.5',             5000,  'UGX', true),
    (org_id, 'PPBS',       'Post-prandial blood glucose',       '2 h after meal',                   'Venous plasma',        'mmol/L',      '< 7.8',              5000,  'UGX', true),
    (org_id, 'HBA1C',      'HbA1c (glycated haemoglobin)',     'Diabetes monitoring',              'Whole blood (EDTA)',   '%',           '< 5.7',              25000, 'UGX', true),
    (org_id, 'LIPID',      'Lipid profile',                    'Cholesterol, HDL, LDL, TG',        'Venous serum',         'mmol/L',      'see report',          20000, 'UGX', true),
    (org_id, 'LFT',        'Liver function tests',             'ALT, AST, ALP, bilirubin, albumin', 'Venous serum',         'U/L, µmol/L', 'see report',          25000, 'UGX', true),
    (org_id, 'RFT',        'Renal function tests',             'Urea, creatinine, eGFR',           'Venous serum',         'mmol/L',      'see report',          20000, 'UGX', true),
    (org_id, 'ELECTRO',    'Electrolytes (Na/K/Cl)',           NULL,                              'Venous serum',         'mmol/L',      'Na 135–145',         15000, 'UGX', true),
    (org_id, 'AMYLASE',    'Serum amylase',                    'Pancreatitis',                     'Venous serum',         'U/L',         '28–100',             15000, 'UGX', true),
    (org_id, 'LIPASE',     'Serum lipase',                     'Pancreatitis',                     'Venous serum',         'U/L',         '< 160',              15000, 'UGX', true),
    (org_id, 'CRP',        'C-reactive protein',               'Inflammation',                     'Venous serum',         'mg/L',        '< 6',                12000, 'UGX', true),
    (org_id, 'PROTEIN',    'Total protein & albumin',          NULL,                              'Venous serum',         'g/L',         'TP 60–80',          10000, 'UGX', true),
    (org_id, 'CALCIUM',    'Serum calcium',                    NULL,                              'Venous serum',         'mmol/L',      '2.1–2.6',            8000,  'UGX', true),
    (org_id, 'URICACID',   'Serum uric acid',                  'Gout workup',                      'Venous serum',         'µmol/L',      'see report',          8000,  'UGX', true),
    (org_id, 'LACTATE',    'Lactate',                          'Shock / sepsis',                   'Venous blood',         'mmol/L',      '0.5–2.0',            20000, 'UGX', true),

    -- ------------------------- Serology / infectious -------------------------
    (org_id, 'HIV',        'HIV 1 & 2 rapid test',             'Screening — confirm reactive',     'Whole blood / serum',  NULL,          'Non-reactive',        5000,  'UGX', true),
    (org_id, 'HBsAG',      'Hepatitis B surface antigen',      NULL,                              'Serum / plasma',       NULL,          'Non-reactive',        8000,  'UGX', true),
    (org_id, 'HCV',        'Hepatitis C antibody',             NULL,                              'Serum / plasma',       NULL,          'Non-reactive',        10000, 'UGX', true),
    (org_id, 'RPR',        'Syphilis screening (RPR)',         'Confirm with TPPA if reactive',    'Serum / plasma',       'titre',       'Non-reactive',        8000,  'UGX', true),
    (org_id, 'WIDAL',      'Typhoid Widal test',               'O & H antigens',                   'Serum',                'titre',       'O ≤ 1:80',           10000, 'UGX', true),
    (org_id, 'TYPHI',      'Typhoid IgM/IgG rapid',            NULL,                              'Whole blood / serum',  NULL,          'Non-reactive',        12000, 'UGX', true),
    (org_id, 'BRUCELLA',   'Brucella antibody screen',         NULL,                              'Serum',                NULL,          'Non-reactive',        12000, 'UGX', true),
    (org_id, 'DENGUE',     'Dengue NS1 antigen',               NULL,                              'Serum',                NULL,          'Non-reactive',        15000, 'UGX', true),
    (org_id, 'COVIDPCR',   'COVID-19 PCR',                     NULL,                              'Nasopharyngeal swab',  'Ct',          'Negative',            60000, 'UGX', true),
    (org_id, 'TOXO',       'Toxoplasma IgM/IgG',               'Pregnancy workup',                 'Serum',                'IU/mL',       'Non-reactive',        20000, 'UGX', true),
    (org_id, 'RUBELLA',    'Rubella IgM',                      'Pregnancy screening',              'Serum',                'IU/mL',       'Non-reactive',        20000, 'UGX', true),

    -- ------------------------- Microbiology / urinalysis -------------------------
    (org_id, 'URINE_DIP',  'Urine dipstick',                   'Protein, glucose, blood, nitrite', 'Urine (midstream)',    NULL,          'Negative',            5000,  'UGX', true),
    (org_id, 'URINE_MS',   'Urine microscopy & culture',       NULL,                              'Urine (midstream)',    'cells/hpf',   'see report',          15000, 'UGX', true),
    (org_id, 'STOOL_OC',   'Stool O & C microscopy',           'Ova & parasites',                 'Stool',                NULL,          'Negative',            5000,  'UGX', true),
    (org_id, 'STOOL_CX',   'Stool culture & sensitivity',      NULL,                              'Stool',                NULL,          'No growth',           25000, 'UGX', true),
    (org_id, 'SPUTUM_AFB', 'Sputum AFB smear',                 'Tuberculosis',                     'Sputum',               'bacilli/100 fields', 'Negative',   5000,  'UGX', true),
    (org_id, 'GENEXPERT',  'GeneXpert MTB/RIF',                'TB + rifampicin resistance',       'Sputum',               'Detected/Not', 'Not detected',       80000, 'UGX', true),
    (org_id, 'WOUND_CS',   'Wound swab culture & sensitivity', NULL,                              'Swab',                  NULL,          'No growth',           20000, 'UGX', true),
    (org_id, 'BLOOD_CX',   'Blood culture & sensitivity',      'Suspected sepsis',                 'Blood (bottles)',      NULL,          'No growth',           40000, 'UGX', true),
    (org_id, 'HPYLORI',    'H. pylori stool antigen',          NULL,                              'Stool',                NULL,          'Non-reactive',        15000, 'UGX', true),

    -- ------------------------- Endocrine / tumour markers -------------------------
    (org_id, 'HCG_QUAL',   'Quantitative β-hCG',               'Pregnancy / trophoblastic',       'Serum / urine',        'mIU/mL',      '< 5',                15000, 'UGX', true),
    (org_id, 'HCG_RAPID',  'Pregnancy test (rapid)',           NULL,                              'Urine',                NULL,          'Negative',            3000,  'UGX', true),
    (org_id, 'TSH',        'Thyroid stimulating hormone',      NULL,                              'Serum',                'mIU/L',       '0.4–4.0',            20000, 'UGX', true),
    (org_id, 'FT4',        'Free T4',                          NULL,                              'Serum',                'pmol/L',      '9–23',               20000, 'UGX', true),
    (org_id, 'PROLACTIN',  'Prolactin',                        NULL,                              'Serum',                'ng/mL',       'see report',          25000, 'UGX', true),
    (org_id, 'PSA',        'Prostate specific antigen',        NULL,                              'Serum',                'ng/mL',       '< 4',               25000, 'UGX', true),
    (org_id, 'AFP',        'Alpha-fetoprotein',                'Hepatocellular carcinoma',         'Serum',                'ng/mL',       'see report',          30000, 'UGX', true),
    (org_id, 'CORTISOL',   'Serum cortisol',                   NULL,                              'Serum',                'nmol/L',      'see report',          25000, 'UGX', true)
  on conflict (organization_id, code) do update set
    name = excluded.name,
    description = excluded.description,
    specimen_type = excluded.specimen_type,
    default_unit = excluded.default_unit,
    reference_range_text = excluded.reference_range_text,
    price = excluded.price,
    currency_code = excluded.currency_code,
    is_active = excluded.is_active;

  -- Mirror the same tests into the Settings → Billing standard_charges
  -- catalog (category 'procedure'). Lab charges are priced from this
  -- catalog first; lab_tests.price is only a fallback.
  insert into public.standard_charges (organization_id, name, category, price, currency_code, is_active)
  select organization_id, name, 'procedure', price, currency_code, is_active
  from public.lab_tests
  where organization_id = org_id
  on conflict (organization_id, category, name) do update set
    price = excluded.price,
    currency_code = excluded.currency_code,
    is_active = excluded.is_active;
end $$;
