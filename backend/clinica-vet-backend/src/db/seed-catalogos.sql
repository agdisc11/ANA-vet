-- Datos de referencia GLOBALES de Vai-Vet (no son de ninguna clínica).
-- Los consumen las calculadoras de Farmacia y Toxicología: sin esto
-- esas pantallas salen vacías.
--
-- Cargar DESPUÉS de schema.sql:
--   mysql -u USUARIO -p clinica_veterinaria < src/db/seed-catalogos.sql

SET NAMES utf8mb4;

-- ── catalogo_medicamentos (7 filas) ─────────────────────────
INSERT IGNORE INTO `catalogo_medicamentos` (`id`, `nombre`, `categoria`, `especie_destino`, `dosis_mg_por_kg`, `dosis_min_mg_kg`, `dosis_max_mg_kg`, `concentracion_mg_ml`, `via_administracion`, `notas_clinicas`, `created_at`) VALUES
  (1, 'Meloxicam', 'AINE', 'general', '0.2000', '0.1000', '0.2000', '5.0000', 'SC, IV, PO', 'Dosis inicial 0.2 mg/kg; mantenimiento 0.1 mg/kg/24h. CONTRAINDICADO en gatos con enfermedad renal.', '2026-05-17 06:42:27'),
  (2, 'Propofol', 'AnestÃ©sico', 'general', '4.0000', '2.0000', '6.0000', '10.0000', 'IV', 'InducciÃ³n: 2â€“6 mg/kg IV lento a efecto. Puede causar apnea transitoria.', '2026-05-17 06:42:27'),
  (3, 'Amoxicilina-Ãcido ClavulÃ¡nico', 'AntibiÃ³tico', 'general', '12.5000', '12.5000', '25.0000', '50.0000', 'PO, SC, IV', '12.5â€“25 mg/kg cada 12h PO. Inyectable: 8.75 mg/kg SC/IV cada 24h.', '2026-05-17 06:42:27'),
  (4, 'Tramadol', 'AnalgÃ©sico opioide', 'canino', '4.0000', '2.0000', '5.0000', '50.0000', 'PO, IV, SC', 'Perros: 2â€“5 mg/kg cada 8â€“12h PO. En gatos: 1â€“2 mg/kg cada 12h con precauciÃ³n.', '2026-05-17 06:42:27'),
  (5, 'Dexametasona', 'Corticosteroide', 'general', '0.1000', '0.1000', '0.5000', '2.0000', 'IV, IM, SC', 'Antiinflamatorio: 0.1â€“0.2 mg/kg. Shock: 0.5â€“1 mg/kg IV. Potencia: 7Ã— prednisolona.', '2026-05-17 06:42:27'),
  (6, 'Ketamina', 'AnestÃ©sico disociativo', 'general', '5.0000', '1.0000', '10.0000', '100.0000', 'IV, IM', 'CRI analgÃ©sico: 0.1â€“0.6 mg/kg/h IV. Siempre combinar con benzodiacepina o alfa-2.', '2026-05-17 06:42:27'),
  (7, 'Furosemida', 'DiurÃ©tico', 'general', '2.0000', '1.0000', '4.0000', '50.0000', 'IV, IM, PO', 'Edema pulmonar agudo: 2â€“4 mg/kg IV. Monitorear Kâº en uso crÃ³nico.', '2026-05-17 06:42:27');

-- ── catalogo_toxicologia (5 filas) ──────────────────────────
INSERT IGNORE INTO `catalogo_toxicologia` (`id`, `toxina`, `especie_afectada`, `dosis_toxica_leve_mg_kg`, `dosis_toxica_moderada_mg_kg`, `dosis_toxica_letal_mg_kg`, `mecanismo`, `signos_clinicos`, `tratamiento_base`, `notas`, `created_at`) VALUES
  (1, 'Teobromina (Chocolate)', 'canino', '20.0000', '40.0000', '100.0000', 'InhibiciÃ³n de fosfodiesterasa â†’ acumulaciÃ³n de AMPc; antagonismo de adenosina.', 'VÃ³mito, diarrea, taquicardia, arritmias, temblores, convulsiones.', '1. Emesis si <2h (apomorfina). 2. CarbÃ³n activado 1â€“4 g/kg. 3. Fluidoterapia. 4. Diazepam.', 'Chocolate negro: ~16 mg/g. Leche: ~2.4 mg/g. Cacao en polvo: ~28 mg/g.', '2026-05-17 06:42:27'),
  (2, 'AcetaminofÃ©n (Paracetamol)', 'felino', '10.0000', '40.0000', '50.0000', 'Deficiencia de glucuroniltransferasa â†’ NAPQI â†’ metahemoglobinemia y daÃ±o hepÃ¡tico.', 'Mucosas marrones, edema facial, disnea, ictericia, colapso.', '1. NAC 140 mg/kg carga, luego 70 mg/kg c/6h Ã—7. 2. Ãcido ascÃ³rbico 30 mg/kg IV. 3. SAMe.', 'EXTREMADAMENTE TÃ“XICO en gatos. Dosis de 10 mg/kg puede ser letal.', '2026-05-17 06:42:27'),
  (3, 'Uvas / Pasas', 'canino', NULL, '11.0000', NULL, 'Mecanismo desconocido. Posiblemente Ã¡cido tartÃ¡rico. Necrosis tubular renal aguda.', 'VÃ³mito, letargia, oliguria/anuria, azotemia, falla renal en 24â€“72h.', '1. Emesis si <2h. 2. CarbÃ³n activado. 3. Fluidoterapia IV agresiva 48h. 4. Monitoreo renal.', 'Toxicidad idiosincrÃ¡tica. Tratar SIEMPRE como emergencia.', '2026-05-17 06:42:27'),
  (4, 'Xilitol', 'canino', '0.1000', '0.5000', NULL, 'EstimulaciÃ³n de insulina pancreÃ¡tica â†’ hipoglucemia. Dosis altas: necrosis hepÃ¡tica.', 'VÃ³mito, ataxia, convulsiones, coma (30â€“60 min). Ictericia, coagulopatÃ­a (12â€“24h).', '1. Dextrosa IV (bolo D50% diluido, luego CRI D5%). 2. Glucemia c/2h. 3. Panel hepÃ¡tico 24â€“48h.', 'Presente en chicles, pasta dental, alimentos light. Xylitol = xilitol.', '2026-05-17 06:42:27'),
  (5, 'Permetrina (Piretroide)', 'felino', NULL, NULL, NULL, 'Canales de Naâº abiertos â†’ hiperexcitabilidad neuronal. Gatos sin glucuroniltransferasa.', 'Temblores intensos, hipersalivaciÃ³n, ataxia, convulsiones, hipertermia.', '1. BaÃ±o con jabÃ³n lavavajillas. 2. Metocarbamol 55â€“220 mg/kg IV. 3. Diazepam. 4. Fluidoterapia.', 'Productos antipulgas caninos con permetrina 45â€“65% son LETALES en gatos.', '2026-05-17 06:42:27');
