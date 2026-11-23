/* Fuel Coach — dataset alimentare italiano offline (fallback).
   Valori nutrizionali di riferimento per 100 g/ml, allineati alle schede CREA
   (AlimentiNUTrizione) e alle etichette dei prodotti italiani comuni.
   Quando Open Food Facts non è raggiungibile, questo dataset garantisce una
   libreria base utilizzabile. I valori sono sempre verificabili dall'utente
   e non sostituiscono la certificazione clinica: per uso professionale
   verificare sempre fonte, parte edibile e metodo di preparazione. */

/* ---- Helpers per costruire le voci cibo in modo compatto ---- */
function _f(id, name, cat, kcal, p, c, fat, scale, fiber, sugar, sodium) {
  return { id: id, name: name, cat: cat, kcal: kcal, p: p, c: c, fat: fat,
    scale: scale !== false, fiber: fiber == null ? null : fiber,
    sugar: sugar == null ? null : sugar, sodium: sodium == null ? null : sodium };
}

var DEFAULT_FOODS = [
  /* ==================== CARBOIDRATI ==================== */
  _f('f_pasta',       'Pasta di semola',              'Carboidrati', 353, 11,   71,   1.5,  true, 3,  3.2, 6),
  _f('f_riso',        'Riso bianco',                  'Carboidrati', 332, 7,    79,   0.6,  true, 1.2, 0.1, 5),
  _f('f_riso_integrale','Riso integrale',              'Carboidrati', 348, 7.5,  76,   2.7,  true, 3.6, 0.6, 4),
  _f('f_paneint',     'Pane integrale',               'Carboidrati', 243, 9,    41,   3.5,  true, 7,  3.2, 480),
  _f('f_pane',        'Pane comune',                  'Carboidrati', 275, 8.5,  55,   1.5,  true, 2.7, 1.5, 500),
  _f('f_panera',      'Pane di segale',               'Carboidrati', 240, 8.5,  48,   1.3,  true, 5,  1.2, 450),
  _f('f_grissini',    'Grissini',                     'Carboidrati', 410, 10,   75,   8,    true, 3,  2,   600),
  _f('f_cracker',     'Cracker',                      'Carboidrati', 430, 9,    70,   12,   true, 2.5, 3,   800),
  _f('f_fette',       'Fette biscottate',             'Carboidrati', 408, 11,   76,   8,    true, 3,  6,   350),
  _f('f_corn',        'Corn flakes',                  'Carboidrati', 357, 7.5,  84,   0.9,  true, 3,  8,   300),
  _f('f_couscous',    'Cous cous cotto',              'Carboidrati', 112, 3.8,  23,   0.2,  true, 1.4, 0.3, 5),
  _f('f_lenticchie',  'Lenticchie cotte',             'Carboidrati', 116, 9,    20,   0.4,  true, 7.9, 0.3, 2),
  _f('f_ceci',        'Ceci cotti',                   'Carboidrati', 164, 8.9,  27,   2.6,  true, 7.6, 0.6, 7),
  _f('f_fagioli',     'Fagioli cannellini cotti',     'Carboidrati', 114, 7,    21,   0.5,  true, 6.4, 0.3, 2),
  _f('f_piselli',     'Piselli cotti',                'Carboidrati', 81, 5.4,  15,   0.4,  true, 5.1, 3.6, 3),
  _f('f_fave',        'Fave secche cotte',            'Carboidrati', 110, 7.6,  18,   0.4,  true, 5.5, 1.5, 4),
  _f('f_soia',        'Latte di soia',                'Latticini',   40,  3.3,  1.8,  1.8,  true, 0.5, 1,  40),
  _f('f_soia_secca',  'Soia secca cotta',             'Carboidrati', 172, 18,   8.4,  9,    true, 6,  0.6, 2),
  _f('f_tofu',        'Tofu',                         'Carboidrati', 76, 8,    1.9,  4.8,  true, 0.3, 0.6, 14),
  _f('f_quinoa',      'Quinoa cotta',                 'Carboidrati', 120, 4.4,  21,   1.9,  true, 2.8, 0.9, 7),
  _f('f_patate',      'Patate',                       'Carboidrati', 85, 2,    17.5, 0.1,  true, 2.2, 0.8, 6),
  _f('f_patate_dolci','Patate dolci americane',       'Carboidrati', 86, 1.6,  20,   0.1,  true, 3,  4.2, 55),
  _f('f_polenta',     'Polenta cotta',                'Carboidrati', 85, 2,    18,   0.3,  true, 1.4, 0.1, 2),
  _f('f_pasta_integra','Pasta integrale',             'Carboidrati', 348, 12,   64,   2.5,  true, 8,  3,   8),
  _f('f_spaghetti_soia','Spaghetti di soia',         'Carboidrati', 355, 36,   36,   9,    true, 5,  1,   10),
  _f('f_gnocchi',     'Gnocchi di patate',            'Carboidrati', 140, 3.5,  27,   1.5,  true, 1.5, 0.5, 15),
  _f('f_tortellini',  'Tortellini',                   'Carboidrati', 300, 10,   50,   6,    true, 1.8, 1,   400),
  _f('f_ravioli',     'Ravioli ricotta e spinaci',    'Carboidrati', 220, 9,    32,   5,    true, 1.5, 1,   350),
  _f('f_lasagna',     'Lasagna al forno',             'Carboidrati', 135, 7,    14,   5,    true, 1.2, 2,   300),
  _f('f_orzo',        'Orzo perlato cotto',           'Carboidrati', 123, 2.3,  28,   0.5,  true, 3,  0.5, 2),
  _f('f_farro',       'Farro cotto',                  'Carboidrati', 110, 3.5,  21,   0.5,  true, 3,  0.5, 2),
  _f('f_miglio',      'Miglio cotto',                 'Carboidrati', 119, 3.5,  23,   1,    true, 1.3, 0.3, 2),
  _f('f_grano_saraceno','Grano saraceno cotto',       'Carboidrati', 92, 3.4,  20,   0.6,  true, 2.7, 0.5, 2),
  _f('f_avena',       'Avena in fiocchi',             'Carboidrati', 379, 13,   68,   6.5,  true, 10,  1,   2),
  _f('f_muesli',      'Muesli',                       'Carboidrati', 370, 8,    68,   6,    true, 6,  12,  5),

  /* ==================== PROTEINE ==================== */
  _f('f_pollo',       'Petto di pollo',               'Proteine',    165, 31,   0,    3.6,  true, null, null, 74),
  _f('f_coscia_pollo','Coscia di pollo',              'Proteine',    209, 26,   0,    10,   true, null, null, 90),
  _f('f_tacchino',    'Fesa di tacchino',             'Proteine',    110, 24,   0,    1.3,  true, null, null, 70),
  _f('f_manzo',       'Manzo magro',                  'Proteine',    130, 26,   0,    3,    true, null, null, 60),
  _f('f_manzo_trita', 'Manzo tritato magro',          'Proteine',    170, 26,   0,    7,    true, null, null, 70),
  _f('f_vitello',     'Vitello',                      'Proteine',    143, 28,   0,    3.5,  true, null, null, 75),
  _f('f_maiale',      'Maiale magro',                 'Proteine',    143, 26,   0,    4,    true, null, null, 70),
  _f('f_coniglio',    'Coniglio',                     'Proteine',    173, 30,   0,    5,    true, null, null, 70),
  _f('f_merluzzo',    'Merluzzo',                     'Proteine',    82,  18,   0,    0.7,  true, null, null, 80),
  _f('f_salmone',     'Salmone',                      'Proteine',    208, 20,   0,    13,   true, null, null, 59),
  _f('f_tonno',       'Tonno al naturale',            'Proteine',    116, 26,   0,    1,    true, null, null, 35),
  _f('f_tonno_sottolio','Tonno sott\'olio sgocciolato','Proteine',   190, 25,   0,    10,   true, null, null, 40),
  _f('f_orata',       'Orata',                        'Proteine',    124, 22,   0,    3.5,  true, null, null, 65),
  _f('f_spigola',     'Spigola',                      'Proteine',    97,  18,   0,    2.5,  true, null, null, 90),
  _f('f_sgombro',     'Sgombro',                      'Proteine',    205, 24,   0,    12,   true, null, null, 90),
  _f('f_acciughe',    'Acciughe',                     'Proteine',    131, 28,   0,    1.5,  true, null, null, 120),
  _f('f_sarde',       'Sarde fresche',                'Proteine',    208, 25,   0,    11,   true, null, null, 100),
  _f('f_gamberi',     'Gamberi',                      'Proteine',    85,  20,   0,    0.5,  true, null, null, 150),
  _f('f_calamari',    'Calamari',                     'Proteine',    92,  16,   0,    2.5,  true, null, null, 110),
  _f('f_cozze',       'Cozze',                        'Proteine',    86,  14,   0,    2.5,  true, null, null, 280),
  _f('f_vongole',     'Vongole',                      'Proteine',    98,  14,   0,    2.5,  true, null, null, 300),
  _f('f_uova',        'Uova',                         'Proteine',    143, 12.4, 0.7,  9.5,  true, null, 0.4, 140),
  _f('f_albume',      "Albume d'uovo",                 'Proteine',    52,  11,   0.7,  0.2,  true, null, null, 160),
  _f('f_bresaola',    'Bresaola',                     'Proteine',    151, 33,   0.5,  2,    true, null, 0.5, 1200),
  _f('f_crudo',       'Prosciutto crudo sgrassato',   'Proteine',    168, 28,   0,    6,    true, null, 0,   1800),
  _f('f_cotto',       'Prosciutto cotto',             'Proteine',    110, 21,   0.7,  2.5,  true, null, 0.7, 1000),
  _f('f_speck',       'Speck',                        'Proteine',    330, 25,   1,    26,   true, null, 1,   1800),
  _f('f_salsiccia',   'Salsiccia',                    'Proteine',    346, 20,   1,    29,   true, null, 1,   900),
  _f('f_wurstel',     'Würstel',                      'Proteine',    290, 12,   2,   26,   true, null, 1,   1000),
  _f('f_mortadella',  'Mortadella',                   'Proteine',    298, 13,   1.5, 26,   true, null, 1,   1200),
  _f('f_proteine',    'Integratore proteico (siero)', 'Proteine',    380, 80,   5,    3,    true, null, 2,   200),
  _f('f_seitan',      'Seitan',                       'Proteine',    145, 75,   4,    0.6,  true, 0.2, 0.5, 30),

  /* ==================== LATTICINI ==================== */
  _f('f_latte',       'Latte parz. scremato',         'Latticini',   46,  3.3,  4.9,  1.5,  true, null, 4.9, 45),
  _f('f_latte_int',   'Latte intero',                 'Latticini',   64,  3.3,  4.8,  3.5,  true, null, 4.8, 45),
  _f('f_riso_latte',  'Latte di riso',                'Latticini',   47,  0.3,  9.2,  1,    true, 0.3, 5,  60),
  _f('f_yogurt',      'Yogurt greco 0%',              'Latticini',   57,  10,   3.6,  0.4,  true, null, 3.2, 35),
  _f('f_yogurt_nat',  'Yogurt bianco naturale',       'Latticini',   61,  3.5,  4.7,  3.3,  true, null, 4.7, 50),
  _f('f_ricotta',     'Ricotta',                      'Latticini',   146, 8.8,  3,    10.9, false, null, 3, 30),
  _f('f_mozzarella',  'Mozzarella',                   'Latticini',   253, 18,   0.7,  19,   false, null, 0.6, 400),
  _f('f_mozzarella_bf','Mozzarella bufala',           'Latticini',   250, 18,   0.5,  20,   false, null, 0.5, 350),
  _f('f_provolone',   'Provolone',                    'Latticini',   350, 28,   0,    26,   false, null, 0, 800),
  _f('f_pecorino',    'Pecorino Romano',              'Latticini',   400, 30,   0,    30,   false, null, 0, 1600),
  _f('f_parmigiano',  'Parmigiano Reggiano',          'Latticini',   400, 33,   0,    28,   false, null, 0, 1500),
  _f('f_grana',       'Grana Padano',                 'Latticini',   398, 33,   0.5,  29,   false, null, 0.5, 1400),
  _f('f_stracchino',  'Stracchino',                   'Latticini',   300, 18,   1,   25,   false, null, 1, 600),
  _f('f_robiola',     'Robiola',                      'Latticini',   300, 14,   1,   27,   false, null, 1, 700),
  _f('f_crescenza',   'Crescenza',                    'Latticini',   250, 14,   1,   21,   false, null, 1, 500),
  _f('f_burro',       'Burro',                        'Latticini',   717, 0.9,  0.1,  81,   false, null, 0.1, 11),
  _f('f_panna',       'Panna da cucina',              'Latticini',   292, 2,    3,   30,   false, null, 3, 40),
  _f('f_panna_fresca','Panna fresca',                 'Latticini',   345, 2.1,  2.8,  36,   false, null, 2.8, 30),
  _f('f_mascarpone',  'Mascarpone',                   'Latticini',   429, 4,    3.5,  44,   false, null, 3.5, 40),
  _f('f_kefir',       'Kefir',                        'Latticini',   64,  3.3,  4.5,  3.5,  true, null, 4.5, 40),

  /* ==================== GRASSI ==================== */
  _f('f_olio',        "Olio extravergine d'oliva",    'Grassi',      899, 0,    0,    100,  false, null, 0, 0),
  _f('f_olio_riso',   'Olio di risa',                 'Grassi',      884, 0,    0,    100,  false, null, 0, 0),
  _f('f_mandorle',    'Mandorle',                     'Grassi',      579, 21,   21,   50,   false, 12.5, 4.4, 1),
  _f('f_noci',        'Noci',                         'Grassi',      654, 15,   14,   65,   false, 6.7, 2.6, 2),
  _f('f_nocciole',    'Nocciole',                     'Grassi',      628, 15,   17,   61,   false, 9.7, 4.3, 0),
  _f('f_pistacchi',   'Pistacchi',                    'Grassi',      560, 20,   28,   45,   false, 10.6, 7.7, 1),
  _f('f_arachidi',    'Arachidi',                     'Grassi',      567, 26,   16,   49,   false, 8.5, 4.7, 18),
  _f('f_anacardi',    'Anacardi',                     'Grassi',      553, 18,   30,   44,   false, 3.3, 5.9, 12),
  _f('f_frsecca',     'Frutta secca mista',           'Grassi',      600, 20,   20,   50,   false, 8, 5, 5),
  _f('f_avocado',     'Avocado',                      'Grassi',      160, 2,    8.5,  15,   false, 6.7, 0.7, 7),
  _f('f_semi_girasole','Semi di girasole',            'Grassi',      584, 21,   20,   51,   false, 8.6, 2.6, 9),
  _f('f_semi_lino',   'Semi di lino',                 'Grassi',      534, 18,   29,   42,   false, 27, 1.7, 30),
  _f('f_semi_chia',   'Semi di chia',                 'Grassi',      486, 17,   42,   31,   false, 34, 0, 16),
  _f('f_semi_zucca',  'Semi di zucca',                'Grassi',      559, 30,   11,   49,   false, 6, 1.4, 7),
  _f('f_maionese',    'Maionese',                     'Grassi',      680, 1,    1,   75,   false, null, 1, 700),
  _f('f_tahin',       'Tahin (crema sesamo)',         'Grassi',      595, 17,   21,   54,   false, 9.3, 0.5, 115),

  /* ==================== VERDURA ==================== */
  _f('f_zucchine',    'Zucchine',                     'Verdura',     17,  1.2,  3,    0.3,  true, 1, 2.5, 8),
  _f('f_insalata',    'Insalata',                     'Verdura',     15,  1.4,  2.2,  0.2,  true, 1.3, 0.8, 28),
  _f('f_lattuga',     'Lattuga',                      'Verdura',     15,  1.4,  2.2,  0.2,  true, 1.3, 0.8, 28),
  _f('f_rucola',      'Rucola',                       'Verdura',     25,  2.6,  3.7,  0.7,  true, 1.6, 2, 47),
  _f('f_spinaci',     'Spinaci',                      'Verdura',     23,  2.9,  3.6,  0.4,  true, 2.2, 0.4, 79),
  _f('f_broccoli',    'Broccoli',                     'Verdura',     34,  2.8,  6.6,  0.4,  true, 2.6, 1.7, 33),
  _f('f_cavolfiore',  'Cavolfiore',                   'Verdura',     25,  1.9,  5,    0.3,  true, 2, 1.9, 30),
  _f('f_cavoli',      'Cavolo cappuccio',             'Verdura',     25,  1.3,  5.8,  0.1,  true, 2.5, 3.2, 27),
  _f('f_cavolo_nero', 'Cavolo nero (cavolo toscano)', 'Verdura',     32,  2.9,  6,    0.5,  true, 3, 2, 35),
  _f('f_verza',       'Verza',                        'Verdura',     25,  2,    4.6,  0.1,  true, 2.8, 2.2, 25),
  _f('f_pomodori',    'Pomodori',                     'Verdura',     18,  1,    3.9,  0.2,  true, 1.2, 2.6, 5),
  _f('f_pomodori_sec','Pomodori secchi',              'Verdura',     258, 14,   34,   5,    true, 12, 8, 3000),
  _f('f_passata',     'Passata di pomodoro',          'Verdura',     30,  1.5,  6,    0.2,  true, 1.5, 3, 20),
  _f('f_concentrato', 'Concentrato di pomodoro',      'Verdura',     82,  4,    16,   0.5,  true, 3, 10, 60),
  _f('f_carote',      'Carote',                       'Verdura',     41,  0.9,  9.6,  0.2,  true, 2.8, 4.7, 69),
  _f('f_cipolla',     'Cipolla',                      'Verdura',     40,  1.1,  9.3,  0.1,  true, 1.7, 4.2, 4),
  _f('f_aglio',       'Aglio',                        'Verdura',     149, 6.4,  33,   0.5,  true, 2.1, 1, 17),
  _f('f_porro',       'Porro',                        'Verdura',     61,  1.5,  14,   0.3,  true, 1.8, 3.9, 20),
  _f('f_asparagi',    'Asparagi',                     'Verdura',     20,  2.2,  3.9,  0.1,  true, 2.1, 1.9, 2),
  _f('f_carciofi',    'Carciofi',                     'Verdura',     47,  3.3,  10,   0.2,  true, 5.4, 1, 12),
  _f('f_finocchi',    'Finocchi',                     'Verdura',     31,  1.2,  7.3,  0.2,  true, 3.1, 1.5, 40),
  _f('f_radice',      'Ravanelli',                    'Verdura',     16,  0.7,  3.4,  0.1,  true, 1.6, 1.9, 39),
  _f('f_cetrioli',    'Cetrioli',                     'Verdura',     15,  0.7,  3.6,  0.1,  true, 0.5, 1.7, 2),
  _f('f_peperoni',    'Peperoni',                     'Verdura',     31,  1,    6,    0.3,  true, 2.1, 4.2, 3),
  _f('f_melanzane',   'Melanzane',                    'Verdura',     25,  1,    5.9,  0.2,  true, 3, 3.5, 2),
  _f('f_fagiolini',   'Fagiolini',                    'Verdura',     31,  1.8,  7,    0.2,  true, 3.4, 1.5, 6),
  _f('f_piselli_freschi','Piselli freschi',           'Verdura',     81,  5.4,  15,   0.4,  true, 5.1, 3.6, 3),
  _f('f_bietole',     'Bietole',                      'Verdura',     19,  1.9,  3.7,  0.2,  true, 2, 1.1, 65),
  _f('f_cicoria',     'Cicoria',                      'Verdura',     23,  1.5,  4.6,  0.3,  true, 4, 0.7, 35),
  _f('f_tarassaco',   'Tarassaco',                    'Verdura',     23,  1.5,  4.6,  0.3,  true, 4, 0.7, 35),
  _f('f_patate_nove','Patate novelle',               'Verdura',     70,  1.5,  15,   0.1,  true, 1.5, 1, 5),
  _f('f_zucca',       'Zucca',                        'Verdura',     26,  1,    6,    0.1,  true, 0.5, 2.8, 1),
  _f('f_cardi',       'Cardi',                        'Verdura',     14,  0.7,  2.9,  0.1,  true, 2.5, 1.5, 20),

  /* ==================== FRUTTA ==================== */
  _f('f_banana',      'Banana',                       'Frutta',      89,  1.1,  22.8, 0.3,  true, 2.6, 12.2, 1),
  _f('f_mela',        'Mela',                         'Frutta',      52,  0.3,  13.8, 0.2,  true, 2.4, 10.4, 1),
  _f('f_arancia',     'Arancia',                      'Frutta',      47,  0.9,  11,   0.1,  true, 2.4, 9.4, 0),
  _f('f_mandarino',   'Mandarino',                    'Frutta',      53,  0.8,  13.3, 0.3,  true, 1.8, 10.6, 0),
  _f('f_limone',      'Limone',                       'Frutta',      29,  1.1,  9.3,  0.3,  true, 2.8, 2.5, 1),
  _f('f_pompelmo',    'Pompelmo',                     'Frutta',      42,  0.8,  11,   0.1,  true, 1.6, 6.9, 1),
  _f('f_kiwi',        'Kiwi',                         'Frutta',      61,  1.1,  15,   0.5,  true, 3, 9, 3),
  _f('f_fragole',     'Fragole',                      'Frutta',      32,  0.7,  7.7,  0.3,  true, 2, 4.9, 1),
  _f('f_lamponi',     'Lampone',                      'Frutta',      52,  1.2,  12,   0.7,  true, 6.5, 4.4, 1),
  _f('f_mirtilli',    'Mirtilli',                     'Frutta',      57,  0.7,  14.5, 0.3,  true, 2.4, 10, 1),
  _f('f_more',        'More',                         'Frutta',      43,  1.4,  9.6,  0.5,  true, 5.3, 4.9, 1),
  _f('f_uva',         'Uva',                          'Frutta',      69,  0.7,  18.1, 0.2,  true, 0.9, 15.5, 2),
  _f('f_uvetta',      'Uvetta',                       'Frutta',      300, 3,    79,   0.5,  false, 3.7, 59, 11),
  _f('f_prugne',      'Prugne',                       'Frutta',      46,  0.7,  11.4, 0.3,  true, 1.4, 9.9, 0),
  _f('f_prugne_secch','Prugne secche',                'Frutta',      240, 2.2,  63,   0.4,  false, 7.1, 38, 2),
  _f('f_albicocche',  'Albicocche',                   'Frutta',      48,  1.4,  11.1, 0.4,  true, 1.6, 9.2, 1),
  _f('f_pesche',      'Pesche',                       'Frutta',      39,  0.9,  9.5,  0.3,  true, 1.5, 8.4, 0),
  _f('f_nettarine',   'Nettarine',                    'Frutta',      44,  1.1,  10.3, 0.3,  true, 1.7, 7.9, 0),
  _f('f_ciliegie',    'Ciliegie',                     'Frutta',      63,  1.4,  16,   0.2,  true, 2.1, 12.8, 0),
  _f('f_cachi',       'Cachi',                        'Frutta',      70,  0.6,  18.6, 0.4,  true, 3.6, 12.5, 1),
  _f('f_fichi',       'Fichi',                        'Frutta',      74,  0.8,  19.2, 0.3,  true, 2.9, 16.3, 1),
  _f('f_fichi_secchi', 'Fichi secchi',                 'Frutta',      249, 3.3,  64,   0.9,  false, 9.8, 48, 11),
  _f('f_melograno',   'Melograno',                    'Frutta',      83,  1.7,  18.7, 1.2,  true, 4, 12.7, 3),
  _f('f_mandorle_ver','Mandorle verdi',               'Frutta',      100, 2,    15,   3,    true, 2, 3, 5),
  _f('f_nespole',     'Nespole',                      'Frutta',      47,  0.4,  11,   0.2,  true, 1.7, 6, 0),
  _f('f_ribes',       'Ribes',                        'Frutta',      56,  1,    14,   0.2,  true, 4, 10, 1),
  _f('f_anguria',     'Anguria',                      'Frutta',      30,  0.6,  7.6,  0.2,  true, 0.4, 6.2, 1),
  _f('f_melone',      'Melone',                       'Frutta',      34,  0.8,  8.2,  0.2,  true, 0.8, 7.9, 16),

  /* ==================== ENERGETICI ==================== */
  _f('f_gel',         'Gel energetico',               'Energetici',  250, 0,    62,   0,    true, null, 25, 50),
  _f('f_barretta',    'Barretta cereali',             'Energetici',  400, 8,    65,   12,   true, 3, 20, 100),
  _f('f_barretta_prot','Barretta proteica',           'Energetici',  380, 35,   30,   12,   true, 3, 5, 200),
  _f('f_sport',       'Bevanda sportiva (100 ml)',    'Energetici',  25,  0,    6,    0,    true, null, 6, 50),
  _f('f_malto',       'Maltodestrine',                'Energetici',  380, 0,    95,   0,    true, null, 0, 50),
  _f('f_miele',       'Miele',                        'Energetici',  320, 0.5,  79,   0,    false, 0.2, 78, 4),
  _f('f_marmellata',  'Marmellata',                   'Energetici',  250, 0.4,  60,   0.1,  false, 0.5, 55, 20),
  _f('f_marmellata_90','Marmellata 90% frutta',       'Energetici',  180, 0.5,  43,   0.1,  false, 1, 40, 10),
  _f('f_cioccolata',  'Cioccolata fondente',          'Energetici',  546, 5,    61,   31,   false, 7, 48, 20),
  _f('f_cioccolata_l','Cioccolata al latte',          'Energetici',  535, 7,    59,   30,   false, 2.5, 55, 80),
  _f('f_caffe',       'Caffè (100 ml)',               'Energetici',  2,   0.1,  0,    0,    false, null, 0, 2),
  _f('f_the',         'Tè (100 ml)',                  'Energetici',  1,   0,    0,    0,    false, null, 0, 2),
  _f('f_energetica',  'Bevanda energetica (100 ml)',  'Energetici',  45,  0,    11,   0,    true, null, 11, 40),
  _f('f_bibita',      'Bibita gassata (100 ml)',      'Energetici',  42,  0,    10.6, 0,    true, null, 10, 5),
  _f('f_succo',       'Succo di frutta (100 ml)',     'Energetici',  45,  0.2,  11,   0,    true, 0.5, 10, 5),
  _f('f_succo_arancia',"Succo d'arancia (100 ml)",    'Energetici',  45,  0.7,  10.4, 0.2,  true, 0.2, 8.5, 1),

  /* ==================== ALTRO ==================== */
  _f('f_salsa_pomodoro','Salsa di pomodoro',          'Altro',       60,  2,    10,   1,    true, 1.5, 5, 400),
  _f('f_pesto',        'Pesto alla genovese',         'Altro',       450, 5,    6,   46,   false, 1, 1, 700),
  _f('f_sugo_ragu',    'Sugo al ragù',                'Altro',       120, 8,    6,   7,    true, 1, 2, 300),
  _f('f_panna_cott',   'Panna cotta',                 'Altro',       200, 3,    20,   12,   false, 0, 15, 40),
  _f('f_tiramisu',     'Tiramisù',                    'Altro',       370, 5,    30,   25,   false, 0.5, 20, 50),
  _f('f_croissant',    'Croissant',                   'Altro',       410, 8,    45,   22,   false, 2, 10, 400),
  _f('f_pizza',        'Pizza margherita',            'Altro',       270, 11,   35,   10,   false, 2, 3, 600),
  _f('f_focaccia',     'Focaccia',                    'Altro',       300, 8,    50,   9,    true, 1.5, 2, 600),
  _f('f_taralli',      'Taralli',                     'Altro',       480, 10,   70,   17,   false, 2, 3, 900),
  _f('f_pandoro',      'Pandoro',                     'Altro',       430, 8,    50,   22,   false, 1, 20, 100),
  _f('f_panettone',    'Panettone',                   'Altro',       430, 8,    55,   20,   false, 1, 25, 100),
  _f('f_colomba',      'Colomba pasquale',            'Altro',       450, 7,    55,   22,   false, 1, 25, 100),
  _f('f_gelato',       'Gelato',                      'Altro',       210, 3.5,  25,   10,   false, 0.5, 22, 50),
  _f('f_yogurt_gelato','Frozen yogurt',               'Altro',       180, 4,    30,   4,    false, 0, 28, 60),
  _f('f_budino',       'Budino al cioccolato',        'Altro',       150, 3,   22,   6,    false, 0.5, 18, 60),
  _f('f_caramello',    'Caramello',                   'Altro',       380, 0,   95,   0,    false, 0, 90, 50),
  _f('f_salsa_soia',   'Salsa di soia',               'Altro',       53,  8,   5,    0.5,  false, 0.5, 2, 5500),
  _f('f_aceto',        'Aceto di vino',               'Altro',       20,  0,   0.5,  0,    false, null, 0.5, 10),
  _f('f_sale',         'Sale marino',                 'Altro',       0,   0,   0,    0,    false, null, 0, 39000),
  _f('f_pepe',         'Pepe nero',                   'Altro',       250, 10,   40,   3,    false, 25, 5, 20),
  _f('f_curry',        'Curry in polvere',            'Altro',       320, 12,   60,   7,    false, 10, 3, 50),
  _f('f_Origano',      'Origano secco',               'Altro',       300, 9,   60,   5,    false, 40, 4, 20),
  _f('f_basilico',     'Basilico fresco',             'Altro',       23,  3,   2.6,  0.5,  true, 1.5, 0.5, 3),
  _f('f_prezzemolo',   'Prezzemolo',                  'Altro',       36,  3,   6,   1,    true, 3, 1, 20),
  _f('f_erba_cipollina','Erba cipollina',             'Altro',       30,  3,   5,   0.5,  true, 2.5, 1, 3),
  _f('f_vino_rosso',   'Vino rosso (100 ml)',         'Altro',       85,  0.1, 2.6,  0,    false, 0, 0.6, 4),
  _f('f_vino_bianco',  'Vino bianco (100 ml)',        'Altro',       82,  0.1, 2.6,  0,    false, 0, 0.6, 4),
  _f('f_birra',        'Birra (100 ml)',              'Altro',       43,  0.5, 3.6,  0,    false, 0, 0, 4),
  _f('f_spumante',     'Spumante (100 ml)',           'Altro',       80,  0.1, 3,   0,    false, 0, 1, 5),
  _f('f_aperitivo',    'Aperitivo analcolico (100 ml)','Altro',      35,  0,   8.5,  0,    false, 0, 8, 10),
  _f('f_coca_zero',    'Cola zero (100 ml)',          'Altro',       0,   0,   0,    0,    false, 0, 0, 10),
  _f('f_acqua',        'Acqua (100 ml)',              'Altro',       0,   0,   0,    0,    false, 0, 0, 0),
  _f('f_acqua_scura',  'Acqua tonica (100 ml)',       'Altro',       34,  0,   8,   0,    false, 0, 7, 8),
  _f('f_icetea',       'Tè freddo (100 ml)',          'Altro',       30,  0,   7,   0,    false, 0, 6, 5),
  _f('f_centrifuga',   'Centrifuga di frutta (100 ml)','Altro',      50,  0.5, 12,   0,    true, 1, 10, 5),
  _f('f_frullato',     'Frullato di frutta (100 ml)', 'Altro',       60,  0.7, 14,   0.3,  true, 1.5, 11, 10),
  _f('f_smoothie',     'Smoothie (100 ml)',           'Altro',       55,  0.5, 13,   0.3,  true, 1, 11, 10)
];

/* ------------------------------------------------------------------ */
/* Schemi: 7 giornate tipo, una per tipo di carico.                    */
/* Ogni alimento ha grammature "base"; le alternative sono gli scambi  */
/* isocalorici. Tutto è modificabile dall'app.                         */
/* ------------------------------------------------------------------ */
function buildDefaultSchemes() {
  var ni = 0, nm = 0;
  function it(foodId, grams, alts) {
    return {
      id: 'i' + (++ni),
      foodId: foodId,
      grams: grams,
      alts: (alts || []).map(function (a) { return { foodId: a[0], grams: a[1] }; })
    };
  }
  function meal(name, items) {
    return { id: 'm' + (++nm), name: name, items: items };
  }

  return [
    {
      id: 's_riposo',
      name: 'Riposo — 1h rulli Z2',
      load: 'riposo',
      adj: 0,
      rule: 'Giorno di riposo: niente pasta a cena, il pranzo resta il pasto con più carboidrati.',
      meals: [
        meal('Colazione', [
          it('f_latte', 350, [['f_soia', 350]]),
          it('f_corn', 90, [['f_fette', 80]]),
          it('f_miele', 30, [['f_marmellata', 35]]),
          it('f_banana', 120)
        ]),
        meal('Colazione extra', [
          it('f_yogurt', 200),
          it('f_marmellata', 30),
          it('f_mandorle', 25)
        ]),
        meal('Pranzo', [
          it('f_pasta', 130, [['f_riso', 140]]),
          it('f_pollo', 180, [['f_merluzzo', 220]]),
          it('f_olio', 15),
          it('f_zucchine', 250, [['f_broccoli', 250]]),
          it('f_grana', 10)
        ]),
        meal('Merenda', [
          it('f_paneint', 80, [['f_pane', 70]]),
          it('f_bresaola', 70, [['f_crudo', 65]]),
          it('f_pomodori', 150)
        ]),
        meal('Cena', [
          it('f_patate', 400, [['f_paneint', 140]]),
          it('f_merluzzo', 200, [['f_tonno', 200]]),
          it('f_olio', 15),
          it('f_insalata', 150),
          it('f_paneint', 50)
        ])
      ]
    },

    {
      id: 's_lavori',
      name: '1h rulli lavori',
      load: 'leggero',
      adj: 0,
      rule: 'Giornata corta ma intensa: carboidrati distribuiti prima e dopo la seduta.',
      meals: [
        meal('Colazione', [
          it('f_latte', 350),
          it('f_corn', 100, [['f_paneint', 130]]),
          it('f_miele', 30),
          it('f_banana', 120)
        ]),
        meal('Spuntino', [
          it('f_yogurt', 200),
          it('f_barretta', 40),
          it('f_mela', 150)
        ]),
        meal('Pranzo', [
          it('f_pasta', 150, [['f_riso', 160]]),
          it('f_pollo', 180),
          it('f_olio', 15),
          it('f_pomodori', 200),
          it('f_grana', 10)
        ]),
        meal('Pre attività', [
          it('f_paneint', 60),
          it('f_bresaola', 50, [['f_crudo', 45]]),
          it('f_banana', 120)
        ]),
        meal('Post attività', [
          it('f_yogurt', 200),
          it('f_uvetta', 30),
          it('f_malto', 30)
        ]),
        meal('Cena', [
          it('f_riso', 120, [['f_pasta', 115]]),
          it('f_salmone', 150, [['f_pollo', 180]]),
          it('f_olio', 15),
          it('f_broccoli', 250)
        ])
      ]
    },

    {
      id: 's_palestra',
      name: 'Palestra',
      load: 'moderato',
      adj: 0,
      rule: 'Doppia seduta bici + palestra: proteine a ogni pasto e carbo concentrati intorno alla palestra.',
      meals: [
        meal('Colazione', [
          it('f_latte', 400),
          it('f_corn', 120, [['f_fette', 105]]),
          it('f_marmellata', 40),
          it('f_uova', 100),
          it('f_banana', 120)
        ]),
        meal('Spuntino', [
          it('f_yogurt', 250),
          it('f_mandorle', 25),
          it('f_paneint', 60)
        ]),
        meal('Pranzo', [
          it('f_riso', 150, [['f_pasta', 140]]),
          it('f_manzo', 200, [['f_tacchino', 230]]),
          it('f_olio', 15),
          it('f_spinaci', 250)
        ]),
        meal('Post palestra', [
          it('f_proteine', 35),
          it('f_malto', 50, [['f_miele', 60]]),
          it('f_banana', 120)
        ]),
        meal('Cena', [
          it('f_paneint', 100, [['f_pane', 90]]),
          it('f_tonno', 180, [['f_pollo', 190]]),
          it('f_olio', 15),
          it('f_insalata', 200),
          it('f_patate', 250),
          it('f_grana', 15)
        ])
      ]
    },

    {
      id: 's_medio',
      name: 'Medio — 3h / 2.30h lavori',
      load: 'intenso',
      adj: 0,
      rule: 'Tre ore con lavori: rifornimento in bici obbligatorio, cena con carboidrati abbondanti per il recupero.',
      meals: [
        meal('Colazione', [
          it('f_latte', 400),
          it('f_corn', 120, [['f_paneint', 160]]),
          it('f_miele', 25),
          it('f_banana', 120)
        ]),
        meal('Spuntino pre', [
          it('f_paneint', 80),
          it('f_bresaola', 60, [['f_crudo', 55]]),
          it('f_mela', 150)
        ]),
        meal('Durante la bici', [
          it('f_gel', 90, [['f_barretta', 55]]),
          it('f_barretta', 60),
          it('f_sport', 1000)
        ]),
        meal('Post bici', [
          it('f_yogurt', 250),
          it('f_miele', 30),
          it('f_uvetta', 30),
          it('f_malto', 30)
        ]),
        meal('Pranzo', [
          it('f_pasta', 160, [['f_riso', 170]]),
          it('f_pollo', 180),
          it('f_olio', 15),
          it('f_zucchine', 250),
          it('f_paneint', 80)
        ]),
        meal('Cena', [
          it('f_riso', 130, [['f_pasta', 125]]),
          it('f_merluzzo', 200, [['f_tonno', 200]]),
          it('f_olio', 15),
          it('f_broccoli', 250),
          it('f_grana', 15)
        ])
      ]
    },

    {
      id: 's_lungo',
      name: 'Lungo — 4h / 3.30h lavori',
      load: 'molto',
      adj: 0,
      rule: 'Quattro ore: colazione ricca, 60-70 g di carboidrati l’ora in bici, recupero entro 30 minuti.',
      meals: [
        meal('Colazione', [
          it('f_latte', 400),
          it('f_paneint', 120, [['f_pane', 105]]),
          it('f_marmellata', 40),
          it('f_banana', 120),
          it('f_miele', 20)
        ]),
        meal('Spuntino pre', [
          it('f_paneint', 80),
          it('f_crudo', 60),
          it('f_mela', 150)
        ]),
        meal('Durante la bici', [
          it('f_gel', 120, [['f_barretta', 75]]),
          it('f_barretta', 90),
          it('f_sport', 1000)
        ]),
        meal('Post bici', [
          it('f_yogurt', 250),
          it('f_malto', 50),
          it('f_uvetta', 40),
          it('f_banana', 120)
        ]),
        meal('Pranzo', [
          it('f_pasta', 170, [['f_riso', 180]]),
          it('f_pollo', 180),
          it('f_olio', 15),
          it('f_pomodori', 200),
          it('f_grana', 15)
        ]),
        meal('Merenda', [
          it('f_paneint', 80),
          it('f_bresaola', 70)
        ]),
        meal('Cena', [
          it('f_patate', 400),
          it('f_merluzzo', 200, [['f_pollo', 180]]),
          it('f_olio', 15),
          it('f_broccoli', 250),
          it('f_paneint', 60)
        ])
      ]
    },

    {
      id: 's_moltolungo',
      name: 'Molto lungo — 5h',
      load: 'molto',
      adj: 6,
      rule: 'Cinque ore: due colazioni, borraccia e gel ogni ora, cena con carboidrati alti ma proteine adeguate.',
      meals: [
        meal('Colazione', [
          it('f_latte', 400),
          it('f_corn', 140, [['f_paneint', 185]]),
          it('f_miele', 30),
          it('f_banana', 120),
          it('f_marmellata', 30)
        ]),
        meal('Spuntino pre', [
          it('f_paneint', 100),
          it('f_crudo', 60),
          it('f_mela', 150)
        ]),
        meal('Durante la bici', [
          it('f_gel', 150, [['f_barretta', 95]]),
          it('f_barretta', 120),
          it('f_sport', 1200)
        ]),
        meal('Post bici', [
          it('f_yogurt', 250),
          it('f_malto', 60),
          it('f_uvetta', 40),
          it('f_banana', 120)
        ]),
        meal('Pranzo', [
          it('f_riso', 180, [['f_pasta', 170]]),
          it('f_pollo', 200),
          it('f_olio', 15),
          it('f_zucchine', 250)
        ]),
        meal('Merenda', [
          it('f_paneint', 80),
          it('f_bresaola', 70),
          it('f_grana', 15)
        ]),
        meal('Cena', [
          it('f_patate', 450),
          it('f_merluzzo', 220, [['f_tonno', 220]]),
          it('f_olio', 15),
          it('f_insalata', 200),
          it('f_paneint', 70)
        ])
      ]
    },

    {
      id: 's_gara',
      name: 'Gara',
      load: 'gara',
      adj: 0,
      rule: 'Colazione 3 ore prima senza fibre, ultimo solido a 3 ore, gel fino a 30 minuti dal via.',
      meals: [
        meal('Colazione (3h prima)', [
          it('f_riso', 150, [['f_pane', 140]]),
          it('f_miele', 30),
          it('f_latte', 200, [['f_soia', 200]]),
          it('f_banana', 120)
        ]),
        meal('Spuntino pre-gara', [
          it('f_barretta', 60),
          it('f_banana', 120)
        ]),
        meal('30 minuti al via', [
          it('f_gel', 40)
        ]),
        meal('Durante la gara', [
          it('f_gel', 240, [['f_barretta', 150]]),
          it('f_sport', 2000),
          it('f_barretta', 80)
        ]),
        meal('Post gara', [
          it('f_proteine', 40),
          it('f_malto', 70),
          it('f_banana', 120)
        ]),
        meal('Pranzo', [
          it('f_pasta', 150, [['f_riso', 160]]),
          it('f_pollo', 180),
          it('f_olio', 12),
          it('f_pomodori', 150)
        ]),
        meal('Cena', [
          it('f_riso', 130),
          it('f_merluzzo', 220, [['f_pollo', 190]]),
          it('f_olio', 12),
          it('f_zucchine', 250),
          it('f_grana', 15)
        ])
      ]
    }
  ];
}

/* ------------------------------------------------------------------ */
/* Atleti demo: 20 profili con fabbisogno diverso.                     */
/* week[i] = id dello schema assegnato a quel giorno (Lun..Dom).       */
/* overrides = personalizzazioni per atleta: chiave "schema|pasto|voce"*/
/* ------------------------------------------------------------------ */
function buildDefaultAthletes() {
  var full = ['s_riposo', 's_lavori', 's_palestra', 's_medio', 's_lungo', 's_moltolungo', 's_gara'];
  var partial = ['s_riposo', 's_lavori', 's_palestra', 's_medio', 's_lungo', 's_moltolungo', null];

  function ath(id, name, base, weight, week, notes) {
    return {
      id: id, name: name, base: base, weight: weight,
      week: week.slice(),
      overrides: {},
      notes: notes || []
    };
  }

  return [
    ath('a_01', 'Mattia Collinucci', 3900, 69, full, [
      { id: 'n1', date: '2026-01-12', text: 'Atleta di riferimento: gli schemi caricati sono calibrati su di lui.' }
    ]),
    ath('a_02', 'Marco Villa', 3400, 72, partial, []),
    ath('a_03', 'Luca Ferretti', 3550, 70, [], []),
    ath('a_04', 'Andrea Bianchi', 3700, 74, full, []),
    ath('a_05', 'Davide Rinaldi', 3200, 66, [], []),
    ath('a_06', 'Simone Greco', 3450, 71, [], []),
    ath('a_07', 'Federico Marchetti', 3800, 76, [], []),
    ath('a_08', 'Alessio Conti', 3350, 69, [], []),
    ath('a_09', 'Riccardo Fontana', 3650, 73, [], []),
    ath('a_10', 'Matteo Serra', 3300, 67, [], []),
    ath('a_11', 'Tommaso Bruni', 3950, 78, [], []),
    ath('a_12', 'Lorenzo De Santis', 3150, 65, [], []),
    ath('a_13', 'Gabriele Moretti', 3500, 72, [], []),
    ath('a_14', 'Nicolò Barone', 3420, 70, [], []),
    ath('a_15', 'Stefano Ricci', 3750, 75, [], []),
    ath('a_16', 'Pietro Gallo', 3280, 68, [], []),
    ath('a_17', 'Emanuele Costa', 3480, 71, [], []),
    ath('a_18', 'Francesco Vitale', 3380, 69, [], []),
    ath('a_19', 'Samuele Lombardi', 3600, 74, [], []),
    ath('a_20', 'Filippo Caruso', 3250, 66, [], [])
  ];
}


/* Il server Node carica questo file per generare lo stato iniziale;
   nel browser questo blocco non viene eseguito. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_FOODS: DEFAULT_FOODS,
    buildDefaultSchemes: buildDefaultSchemes,
    buildDefaultAthletes: buildDefaultAthletes
  };
}
