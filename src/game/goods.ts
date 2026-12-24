/**
 * The menu: everything the motocar fetches from whoever sells it and takes to whoever ordered it.
 *
 * A new item is one entry here, and that is all when it travels as a cargo that already exists. For a new model, add its
 * kind and specs to src/vehicle/contracts.ts and a builder to src/vehicle/cargo: the compiler lists what is missing, and
 * test/jobs.test.ts takes every entry for a drive.
 *
 * Saves never mention goods, so entries can be added, renamed or removed without touching anybody's progress.
 */
import type { MarkerSpec } from '../core/contracts';
import type { Txt } from '../core/lang';
import type { CargoKind } from '../vehicle/contracts';
import type { LotKind } from '../world/layout';
import type { JobKind, Keep } from './types';

const T = (pt: string, en: string): Txt => ({ pt, en });

export type GoodTag = 'fragile' | 'heavy' | 'fresh' | 'hot' | 'cold' | 'level';

export interface Good {
  id: string;
  /** Kind of job it shows up as on the board. */
  kind: JobKind;
  cargo: CargoKind;
  /** Announced when it unlocks, and the headline when there are no `titles`. */
  name: Txt;
  titles?: Txt[];
  /** Fame level it starts at, when later than its kind's. */
  level?: number;
  /** Sign over the pickup; its kind's by default. */
  icon?: MarkerSpec['icon'];
  /** Places (PLACE_SEEDS) and shops (SHOPS) that sell it. */
  from: string[];
  /** Who orders it: places, shops, or any building of a kind ('house', 'sobrado', 'shop'). Repeat one to make it likelier. */
  to: string[];
  /** Fewest and most items on a trip. The most comes with fame and a bigger bed. */
  n: [number, number];
  /** Most stops on a trip; 1 by default. */
  stops?: number;
  /** Metres, as the vulture flies, from one stop to the next. */
  reach: [number, number];
  /** What the freshness gauge measures, and the share of it lost every second. */
  keep?: Keep;
  decay?: number;
  tags: GoodTag[];
  pay: number;
  fame: number;
  time?: number;
  /** What the customer says; the lines of its kind (DELIVERY) by default. */
  good?: Txt[];
  bad?: Txt[];
  /** Their last words before the motocar leaves, with a portrait and room for a story, on top of those of its kind (farewells.ts). */
  bye?: Txt[];
  sorry?: Txt[];
}

export const GOODS: Good[] = [
  // ---- market run
  {
    id: 'pacova', kind: 'feira', cargo: 'pacova', icon: 'banana', name: T('Banana pacovã', 'Pacovã plantains'),
    titles: [T('Pacovã de respeito', 'Plantains of substance'), T('Cacho maior que o freguês', 'A bunch bigger than the buyer')],
    from: ['banca', 'banca', 'mercado'], to: ['house', 'house', 'sobrado', 'cafe', 'peixaria'], n: [2, 5], stops: 3, reach: [80, 260], tags: [], pay: 1.02, fame: 1,
    good: [T('Isso não é banana, é um remo!', "That's not a banana, that's a paddle!"), T('Frita com canela some em cinco minutos.', 'Fried with cinnamon, gone in five minutes.')],
    bad: [T('Pedi pacovã, veio purê.', 'I ordered plantains and got purée.')],
    bye: [
      T('Que cacho bonito! Vou fritar com canela na beira da janela, pra vizinhança sofrer.', "What a handsome bunch! I'll fry them with cinnamon by the window, so the neighbours suffer."),
      T('Cada pacovã dessa é um almoço. Se sobrar, é janta. Se sobrar da janta, a visita era pouca.', "Each of these plantains is a lunch. What's left is dinner. If dinner leaves some, there were too few guests."),
    ],
    sorry: [T('Já veio amassada pro mingau? Olha, que serviço completo.', 'Ready mashed for porridge? My, what full service.')],
  },
  {
    id: 'farinha', kind: 'feira', cargo: 'farinha', name: T('Farinha do Uarini', 'Uarini farinha'),
    titles: [T('Farinha pro mês (ou pra semana)', 'A month of farinha (or a week)')],
    from: ['mercado', 'francesa', 'porto'], to: ['house', 'house', 'sobrado', 'peixaria'], n: [2, 4], stops: 2, reach: [90, 320], tags: ['heavy'], pay: 1.08, fame: 1,
    good: [T('Da ovinha! Agora o almoço pode existir.', 'The pearly kind! Now lunch can exist.'), T('Crocante. Quase perdi um dente. Perfeita!', 'Crunchy. Nearly lost a tooth. Perfect!')],
    bad: [T('Meia saca ficou pros pombos, foi?', 'Did the pigeons get half the sack?')],
    bye: [
      T('Casa sem farinha não é casa, é só parede. Agora sim: chama o povo pro almoço!', "A home without farinha is just walls. Now we're talking: call everyone to lunch!"),
      T('Do Uarini, da ovinha, sem faltar um grão. Eu contei. ...Tá, não contei, mas senti.', "From Uarini, the pearly kind, not a grain missing. I counted. ...Fine, I didn't, but I can feel it."),
    ],
    sorry: [T('Com esse rastro de farinha na rua ninguém mais se perde. João e Maria iam gostar de ti.', 'With that trail of farinha down the road nobody will ever get lost. Hansel and Gretel would love you.')],
  },
  {
    id: 'frutas', kind: 'feira', cargo: 'frutas', name: T('Frutas da terra', 'Local fruit'),
    titles: [T('Tucumã, cupuaçu e companhia', 'Tucumã, cupuaçu and friends')],
    from: ['mercado', 'francesa', 'banca'], to: ['flau', 'acaiteria', 'cafe', 'hospital', 'house', 'sobrado'], n: [2, 5], stops: 2, reach: [110, 420], tags: [], pay: 1.08, fame: 1.05,
    good: [T('Cheirou a cupuaçu até na outra rua!', 'I could smell the cupuaçu from the next street!')],
    bad: [T('Virou suco antes do liquidificador.', 'It was juice before it met the blender.')],
    bye: [
      T('Cupuaçu, tucumã e taperebá na mesma caixa! Minha cozinha acaba de virar perfumaria.', 'Cupuaçu, tucumã and taperebá in one crate! My kitchen just turned into a perfume shop.'),
      T('Com esse cupuaçu eu faço creme, faço bombom e faço as pazes com a minha irmã.', "With this cupuaçu I'll make cream, make sweets and make peace with my sister."),
    ],
    sorry: [T('O cupuaçu abraçou o tucumã com força demais. Vou servir de salada e dizer que era a ideia.', "The cupuaçu hugged the tucumã a bit too hard. I'll serve it as fruit salad and say it was the plan.")],
  },
  {
    id: 'agua', kind: 'feira', cargo: 'galao', level: 3, name: T('Água mineral', 'Drinking water'),
    titles: [T('Vinte litros de paz', 'Twenty litres of peace')],
    from: ['gelo'], to: ['house', 'house', 'sobrado', 'campinho', 'curral_garantido'], n: [2, 6], stops: 3, reach: [100, 300], tags: ['heavy'], pay: 1.08, fame: 1.05,
    good: [T('Chegou a água! Com esse calor, já bebi metade.', 'Water! In this heat, I drank half already.')],
    bad: [T('Galão mais vazio que a minha carteira.', 'This jug is emptier than my wallet.')],
    bye: [
      T('Moro na beira do maior rio do mundo e tava com sede. Valeu por resolver essa vergonha.', 'I live by the biggest river in the world and I was thirsty. Thanks for ending the embarrassment.'),
      T('Vinte litros! O primeiro copo é teu, o segundo é da planta e o resto a gente negocia.', 'Twenty litres! The first glass is yours, the second is for the plant, and the rest is negotiable.'),
    ],
    sorry: [T('Vinte litros? Aqui tem uns doze, mais oito de emoção.', 'Twenty litres? I count twelve, plus eight of excitement.')],
  },

  // ---- fresh fish
  {
    id: 'peixe', kind: 'fish', cargo: 'caixaPeixe', name: T('Peixe fresco', 'Fresh fish'),
    titles: [T('Tambaqui fresco', 'Fresh tambaqui'), T('Jaraqui pro almoço', 'Jaraqui for lunch')],
    from: ['mercado', 'francesa', 'porto'], to: ['peixaria', 'shop', 'sobrado'], n: [2, 5], reach: [200, 460], keep: 'fresh', decay: 0.009, tags: ['fresh'], pay: 1.18, fame: 1.15,
    bye: [
      T('Espia o olho desse peixe: tá mais acordado que eu! Vai pra brasa com limão e respeito.', "Look at that eye: this fish is more awake than I'm! Onto the coals, with lime and respect."),
      T('Quem come jaraqui não sai mais daqui. Quem entrega ligeiro assim, então, já pode pedir o título de eleitor.', 'Eat jaraqui and you never leave, they say. Deliver it this fast and you may as well register to vote.'),
    ],
    sorry: [
      T('Axi, que pitiú! Até o gato cheirou, pensou na vida e foi embora.', 'Ugh, what a stink! Even the cat had a sniff, thought about his life and left.'),
      T('Esse peixe viu coisa no caminho, maninh{o|a}. Dá pra ver no olho dele.', 'This fish saw things on the way, friend. You can tell from his eyes.'),
    ],
  },
  {
    id: 'bodo', kind: 'fish', cargo: 'bodo', name: T('Bodó vivo', 'Live bodó'),
    titles: [T('Bodó com pressa', 'Bodó in a hurry'), T('Futura caldeirada', 'Future fish stew')],
    // It breathes air: it can wait for hours, and resents every minute.
    from: ['bodozeiro', 'bodozeiro', 'francesa', 'mercado'], to: ['kikao', 'peixaria', 'house', 'sobrado'], n: [1, 4], reach: [160, 480], keep: 'fresh', decay: 0.004, tags: ['fresh', 'heavy'], pay: 1.16, fame: 1.2,
    good: [T('Feio e fresco, do jeito que eu gosto.', 'Ugly and fresh, just how I like it.'), T('Tá me encarando. Vai pra panela com respeito.', "He's staring at me. Into the pot, respectfully.")],
    bad: [T('Esse bodó desistiu no caminho.', 'This bodó gave up along the way.')],
    bye: [
      T('Vivo e de mau humor: é assim que bodó tem que chegar. Hoje aparece parente que eu nem conheço.', "Alive and in a foul mood: just how a bodó should arrive. Tonight I'll meet relatives I never knew I had."),
      T('Feio desse jeito, só a minha foto da carteira. E a foto não dá caldeirada. Valeu, maninh{o|a}!', "The only thing this ugly is my ID photo, and you can't make stew out of that. Thanks, friend!"),
    ],
    sorry: [T('Bodó respira fora d’água, passa dias na lama, sobrevive a tudo. Menos à tua direção.', 'A bodó breathes air, lives in mud for days, survives anything. Except your driving.')],
  },

  // ---- street food
  {
    id: 'tacaca', kind: 'lanche', cargo: 'tacaca', name: T('Tacacá', 'Tacacá'),
    titles: [T('Tacacá pelando', 'Piping hot tacacá'), T('Quatro cuias e uma oração', 'Four bowls and a prayer')],
    from: ['tacaca'], to: ['house', 'sobrado', 'praca_bois', 'praca_cristo', 'curral_garantido', 'oficina'], n: [1, 3], reach: [120, 420], keep: 'hot', decay: 0.0065, tags: ['hot', 'level'], pay: 1.24, fame: 1.25,
    good: [T('Tremeu até o cotovelo! É do bom.', 'I went numb to the elbows! The good stuff.'), T('Fervendo, e 36 graus na rua. Assim que é.', 'Boiling hot, on a 36-degree day. As it should be.')],
    bad: [T('Cadê o tucupi? Tá todo no teu motocar!', "Where's the tucupi? It's all over your motocar!")],
    bye: [
      T('A Tia Nazaré não atravessa nem a cozinha dela sem derramar. Tu atravessou a ilha!', "Tia Nazaré can't cross her own kitchen without spilling some. You crossed the island!"),
      T('Pelando, com jambu e camarão, nesse calorão. A gente sua, maninh{o|a}, mas sua feliz.', 'Boiling hot, with jambu and shrimp, in this heat. We sweat, friend, but we sweat happy.'),
    ],
    sorry: [T('A cuia chegou, o camarão chegou. O tucupi, pelo visto, desceu antes pra dar uma volta.', 'The bowl arrived, the shrimp arrived. The tucupi, it seems, got off early for a stroll.')],
  },
  {
    id: 'piracui', kind: 'lanche', cargo: 'piracui', icon: 'piracui', name: T('Bolinho de piracuí', 'Piracuí fritters'),
    titles: [T('Bolinho de piracuí', 'Piracuí fritters'), T('Quarenta bolinhos (contados)', 'Forty fritters (counted)')],
    from: ['piracuizeira', 'piracuizeira', 'peixaria'], to: ['shop', 'sobrado', 'oficina', 'galpao_garantido', 'galpao_caprichoso', 'bumbodromo'], n: [1, 4], reach: [140, 440], keep: 'hot', decay: 0.0055, tags: ['hot'], pay: 1.18, fame: 1.15,
    good: [T('Só mais um... só mais um... acabou?!', 'Just one more... one more... they are gone?!'), T('Eram quarenta. Contei trinta e nove. Tava bom?', 'There were forty. I count thirty-nine. Tasty?')],
    bad: [T('Isso aqui já é farofa de piracuí.', 'This is piracuí crumble by now.')],
    bye: [
      T('Eram quarenta, né? Me dá um minuto. ...Eram trinta e quatro. Que entrega maravilhosa!', 'There were forty, right? Give me a minute. ...There were thirty-four. What a marvellous delivery!'),
      T('Quentinho e crocante! Vai embora, maninh{o|a}, antes que eu te ofereça um e me arrependa.', 'Hot and crunchy! Off you go, friend, before I offer you one and regret it.'),
    ],
    sorry: [T('Bolinho não chegou nenhum, mas a farofa dá pra família inteira. Vou dizer que eu pedi assim.', "Not one fritter made it, but there's crumble for the whole family. I'll say I ordered it like this.")],
  },
  {
    id: 'flau', kind: 'lanche', cargo: 'flau', icon: 'flau', level: 3, name: T('Flau', 'Flau ice pops'),
    titles: [T('Flau antes que vire suco', 'Flau before it turns to juice'), T('Flau pra molecada', 'Ice pops for the kids')],
    from: ['flau'], to: ['campinho', 'praca_bois', 'praca_bois', 'praca_cristo', 'curral_garantido', 'curral_caprichoso', 'house'], n: [1, 4], reach: [140, 460], keep: 'cold', decay: 0.0085, tags: ['cold'], pay: 1.24, fame: 1.25,
    good: [T('Morde a pontinha e corre!', 'Bite the corner and run!'), T('Flau, flal, din-din... tanto faz, me dá dois.', 'Flau, flal, din-din... whatever, give me two.')],
    bad: [T('Isso é um saquinho de suco morno.', 'This is a little bag of warm juice.')],
    bye: [
      T('Flau, flal, din-din, sacolé... Aqui só tem uma regra: quem brigar pelo nome fica sem.', 'Flau, flal, din-din, sacolé... One rule here: whoever fights over the name gets none.'),
      T('Espia a fila que já formou: tem curumim, tem cunhantã e tem o meu tio de cinquenta anos.', "Look at the queue already: there are boys, there are girls and there's my fifty-year-old uncle."),
    ],
    sorry: [T('Derreteu tudo. Bora chamar de suco e cobrar mais caro.', "It all melted. Let's call it juice and charge more.")],
  },
  {
    id: 'caboquinho', kind: 'lanche', cargo: 'caboquinho', icon: 'caboquinho', level: 3, name: T('X-caboquinho', 'X-caboquinho'),
    titles: [T('Café da manhã reforçado', 'A proper breakfast'), T('X-caboquinho pra equipe', 'X-caboquinho for the crew')],
    from: ['cafe'], to: ['hospital', 'hospital', 'porto', 'oficina', 'galpao_caprichoso', 'posto_centro', 'shop'], n: [1, 4], reach: [140, 460], keep: 'hot', decay: 0.005, tags: ['hot'], pay: 1.2, fame: 1.2,
    good: [T('Tucumã, queijo e pacovã. Agora eu sou gente.', 'Tucumã, cheese and plantain. I am human again.')],
    bad: [T('O tucumã ficou todo no papel...', 'All the tucumã stayed on the paper...')],
    bye: [
      T('Tucumã, queijo coalho e pacovã frita no pão quente. Se isso não é cultura, eu não sei o que é.', "Tucumã, grilled cheese and fried plantain in warm bread. If that isn't culture, I don't know what is."),
      T('A turma agradece! Com fome, aqui ninguém tava dando nem bom dia.', 'The whole crew thanks you! On an empty stomach, nobody here was even saying good morning.'),
    ],
    sorry: [T('O queijo fugiu, o tucumã se escondeu e sobrou o pão pra contar a história.', 'The cheese fled, the tucumã hid, and only the bread is left to tell the tale.')],
  },

  // ---- the old specialists
  {
    id: 'gelo', kind: 'ice', cargo: 'gelo', name: T('Gelo', 'Ice'), titles: [T('Gelo pra festa', 'Party ice')],
    from: ['gelo'], to: ['mercado', 'shop', 'shop'], n: [3, 5], reach: [180, 480], keep: 'cold', decay: 0.0085, tags: ['fresh'], pay: 1.12, fame: 1.1,
    bye: [
      T('Gelo em Parintins, com 36 graus! Deixa eu tirar uma foto, senão ninguém acredita.', 'Ice, in Parintins, at 36 degrees! Let me take a photo or nobody will believe me.'),
      T('A cerveja agradece, o guaraná agradece e o vizinho, que já vinha chegando, agradece também.', 'The beer thanks you, the guaraná thanks you, and so does the neighbour who was just dropping by.'),
    ],
    sorry: [T('Eu pedi gelo e chegou uma lembrança do gelo. Bom, já dá pra lavar a calçada.', 'I ordered ice and got the memory of ice. Well, it will do for washing the pavement.')],
  },
  {
    id: 'acai', kind: 'acai', cargo: 'acai', name: T('Açaí', 'Açaí'), titles: [T('Açaí do bom', 'The good açaí')],
    from: ['francesa'], to: ['acaiteria', 'shop'], n: [3, 6], reach: [220, 560], tags: ['fragile'], pay: 1.25, fame: 1.4, time: 1.05,
    bye: [
      T('Grosso, roxo e com farinha, do jeito que a natureza mandou. Se pedirem granola, eu ligo pra polícia.', "Thick, purple and with farinha, as nature intended. If anybody asks for granola, I'm calling the police."),
      T('Meu dente vai ficar roxo até domingo e a minha rede já tá me chamando. Açaí é isso, maninh{o|a}.', "My teeth will be purple until Sunday and my hammock is already calling. That's açaí for you, friend."),
    ],
    sorry: [T('A rua bebeu metade. Espia lá o asfalto: roxo e satisfeito.', 'The road drank half of it. Look at that tarmac: purple and satisfied.')],
  },
];

const BUILDINGS: Record<LotKind, boolean> = { house: true, sobrado: true, shop: true, vacant: false };
/** Tells "any house" from the id of one particular place. */
export const isBuilding = (to: string): to is LotKind => BUILDINGS[to as LotKind] ?? false;
