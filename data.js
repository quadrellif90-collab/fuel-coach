/* Fuel Coach — dati di partenza: alimenti e atleti dimostrativi.
   I valori nutrizionali sono segnaposto per 100 g/ml, non estratti né certificati da CREA/BDA.
   Sostituiscili o verificali su una fonte autorevole prima dell'uso professionale. */

var DEFAULT_FOODS = [
  /* Carboidrati */
  { id:'f_pasta',      name:'Pasta di semola',        cat:'Carboidrati', kcal:353, p:11,   c:71,   fat:1.5,  scale:true },
  { id:'f_riso',       name:'Riso bianco',            cat:'Carboidrati', kcal:332, p:7,    c:79,   fat:0.6,  scale:true },
  { id:'f_paneint',    name:'Pane integrale',         cat:'Carboidrati', kcal:243, p:9,    c:41,   fat:3.5,  scale:true },
  { id:'f_pane',       name:'Pane comune',            cat:'Carboidrati', kcal:275, p:8.5,  c:55,   fat:1.5,  scale:true },
  { id:'f_patate',     name:'Patate',                 cat:'Carboidrati', kcal:85,  p:2,    c:17.5, fat:0.1,  scale:true },
  { id:'f_fette',      name:'Fette biscottate',       cat:'Carboidrati', kcal:408, p:11,   c:76,   fat:8,    scale:true },
  { id:'f_corn',       name:'Corn flakes',            cat:'Carboidrati', kcal:357, p:7.5,  c:84,   fat:0.9,  scale:true },
  { id:'f_couscous',   name:'Cous cous cotto',        cat:'Carboidrati', kcal:112, p:3.8,  c:23,   fat:0.2,  scale:true },
  { id:'f_lenticchie', name:'Lenticchie cotte',       cat:'Carboidrati', kcal:116, p:9,    c:20,   fat:0.4,  scale:true },
  { id:'f_ceci',       name:'Ceci cotti',             cat:'Carboidrati', kcal:164, p:8.9,  c:27,   fat:2.6,  scale:true },

  /* Proteine */
  { id:'f_pollo',      name:'Petto di pollo',         cat:'Proteine',    kcal:165, p:31,   c:0,    fat:3.6,  scale:true },
  { id:'f_tacchino',   name:'Fesa di tacchino',       cat:'Proteine',    kcal:110, p:24,   c:0,    fat:1.3,  scale:true },
  { id:'f_manzo',      name:'Manzo magro',            cat:'Proteine',    kcal:130, p:26,   c:0,    fat:3,    scale:true },
  { id:'f_merluzzo',   name:'Merluzzo',               cat:'Proteine',    kcal:82,  p:18,   c:0,    fat:0.7,  scale:true },
  { id:'f_salmone',    name:'Salmone',                cat:'Proteine',    kcal:208, p:20,   c:0,    fat:13,   scale:true },
  { id:'f_tonno',      name:'Tonno al naturale',      cat:'Proteine',    kcal:116, p:26,   c:0,    fat:1,    scale:true },
  { id:'f_uova',       name:'Uova',                   cat:'Proteine',    kcal:143, p:12.4, c:0.7,  fat:9.5,  scale:true },
  { id:'f_bresaola',   name:'Bresaola',               cat:'Proteine',    kcal:151, p:33,   c:0.5,  fat:2,    scale:true },
  { id:'f_crudo',      name:'Prosciutto crudo sgrassato', cat:'Proteine', kcal:168, p:28,  c:0,    fat:6,    scale:true },
  { id:'f_grana',      name:'Grana Padano',           cat:'Proteine',    kcal:398, p:33,   c:0.5,  fat:29,   scale:false },
  { id:'f_proteine',   name:'Integratore proteico',   cat:'Proteine',    kcal:380, p:80,   c:5,    fat:3,    scale:true },

  /* Latticini */
  { id:'f_latte',      name:'Latte parz. scremato',   cat:'Latticini',   kcal:46,  p:3.3,  c:4.9,  fat:1.5,  scale:true },
  { id:'f_soia',       name:'Latte di soia',          cat:'Latticini',   kcal:40,  p:3.3,  c:1.8,  fat:1.8,  scale:true },
  { id:'f_yogurt',     name:'Yogurt greco 0%',        cat:'Latticini',   kcal:57,  p:10,   c:3.6,  fat:0.4,  scale:true },
  { id:'f_ricotta',    name:'Ricotta',                cat:'Latticini',   kcal:146, p:8.8,  c:3,    fat:10.9, scale:false },
  { id:'f_mozzarella', name:'Mozzarella',             cat:'Latticini',   kcal:253, p:18,   c:0.7,  fat:19,   scale:false },

  /* Grassi */
  { id:'f_olio',       name:'Olio extravergine',      cat:'Grassi',      kcal:899, p:0,    c:0,    fat:100,  scale:false },
  { id:'f_mandorle',   name:'Mandorle',               cat:'Grassi',      kcal:579, p:21,   c:21,   fat:50,   scale:false },
  { id:'f_frsecca',    name:'Frutta secca mista',     cat:'Grassi',      kcal:600, p:20,   c:20,   fat:50,   scale:false },
  { id:'f_avocado',    name:'Avocado',                cat:'Grassi',      kcal:160, p:2,    c:8.5,  fat:15,   scale:false },

  /* Verdura */
  { id:'f_zucchine',   name:'Zucchine',               cat:'Verdura',     kcal:17,  p:1.2,  c:3,    fat:0.3,  scale:true },
  { id:'f_insalata',   name:'Insalata',               cat:'Verdura',     kcal:15,  p:1.4,  c:2.2,  fat:0.2,  scale:true },
  { id:'f_broccoli',   name:'Broccoli',               cat:'Verdura',     kcal:34,  p:2.8,  c:6.6,  fat:0.4,  scale:true },
  { id:'f_spinaci',    name:'Spinaci',                cat:'Verdura',     kcal:23,  p:2.9,  c:3.6,  fat:0.4,  scale:true },
  { id:'f_pomodori',   name:'Pomodori',               cat:'Verdura',     kcal:18,  p:1,    c:3.9,  fat:0.2,  scale:true },
  { id:'f_carote',     name:'Carote',                 cat:'Verdura',     kcal:41,  p:0.9,  c:9.6,  fat:0.2,  scale:true },
  { id:'f_passata',    name:'Passata di pomodoro',    cat:'Verdura',     kcal:30,  p:1.5,  c:6,    fat:0.2,  scale:true },

  /* Frutta */
  { id:'f_banana',     name:'Banana',                 cat:'Frutta',      kcal:89,  p:1.1,  c:22.8, fat:0.3,  scale:true },
  { id:'f_mela',       name:'Mela',                   cat:'Frutta',      kcal:52,  p:0.3,  c:13.8, fat:0.2,  scale:true },
  { id:'f_arancia',    name:'Arancia',                cat:'Frutta',      kcal:47,  p:0.9,  c:11,   fat:0.1,  scale:true },
  { id:'f_uvetta',     name:'Uvetta',                 cat:'Frutta',      kcal:300, p:3,    c:79,   fat:0.5,  scale:true },

  /* Energetici */
  { id:'f_gel',        name:'Gel energetico',         cat:'Energetici',  kcal:250, p:0,    c:62,   fat:0,    scale:true },
  { id:'f_barretta',   name:'Barretta cereali',       cat:'Energetici',  kcal:400, p:8,    c:65,   fat:12,   scale:true },
  { id:'f_sport',      name:'Bevanda sportiva (100 ml)', cat:'Energetici', kcal:25, p:0,   c:6,    fat:0,    scale:true },
  { id:'f_malto',      name:'Maltodestrine',          cat:'Energetici',  kcal:380, p:0,    c:95,   fat:0,    scale:true },
  { id:'f_miele',      name:'Miele',                  cat:'Energetici',  kcal:320, p:0.5,  c:79,   fat:0,    scale:true },
  { id:'f_marmellata', name:'Marmellata',             cat:'Energetici',  kcal:250, p:0.4,  c:60,   fat:0.1,  scale:true }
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
