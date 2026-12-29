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

export type GoodTag = 'fragile' | 'heavy' | 'rolls' | 'fresh' | 'hot' | 'cold' | 'level' | 'urgent';

/** What the customer has to say about this in particular; the lines of its kind otherwise. */
export interface Talk {
  /** On the receipt, in place of those in DELIVERY (chatter.ts). */
  good?: Txt[];
  bad?: Txt[];
  /** Their last words before the motocar leaves, with a portrait and room for a story, on top of those of its kind (farewells.ts). */
  bye?: Txt[];
  sorry?: Txt[];
}

export interface Good extends Talk {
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
  /** Furthest a named place on the list may be, when it is worth a longer trip than any old house. */
  far?: number;
  /** What the freshness gauge measures, and the share of it lost every second. */
  keep?: Keep;
  decay?: number;
  tags: GoodTag[];
  pay: number;
  fame: number;
  time?: number;
}

const DRUMS = {
  good: [T('Chegou afinado! Escuta só: TUM!', 'Still in tune! Listen: BOOM!')],
  bad: [T('Esse couro já era. Agora é mesa.', "This skin is done for. It's a table now.")],
  bye: [
    T('Tambor ninguém carrega: acompanha. Eu vi que tu veio batendo o pé o caminho todo.', 'Nobody hauls a drum: you keep it company. I saw you tapping your foot the whole way.'),
    T('Hoje até quem não sabe dançar vai ter vergonha de ficar parado. Fica, que já vai começar!', "Today even people who can't dance will be ashamed to stand still. Stay, we're about to start!"),
  ],
  sorry: [T('Veio tocando sozinho em cada buraco, foi? O pior é que o ritmo ficou bom. Vou copiar.', 'It played itself on every pothole, did it? Worst of all, the beat is good. I am stealing it.')],
};

export const GOODS: Good[] = [
  // ---- market run
  {
    id: 'pacova', kind: 'feira', cargo: 'pacova', icon: 'banana', name: T('Banana pacovã', 'Pacovã plantains'),
    titles: [T('Pacovã de respeito', 'Plantains of substance'), T('Cacho maior que o freguês', 'A bunch bigger than the buyer')],
    from: ['banca', 'banca', 'mercado', 'parananema'], to: ['house', 'house', 'sobrado', 'cafe', 'peixaria'], n: [2, 5], stops: 3, reach: [80, 260], far: 800, tags: [], pay: 1.02, fame: 1,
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
    from: ['mercado', 'francesa', 'porto', 'aninga'], to: ['house', 'house', 'sobrado', 'peixaria', 'mercado'], n: [2, 4], stops: 2, reach: [90, 320], far: 1000, tags: ['heavy'], pay: 1.08, fame: 1,
    good: [T('Da ovinha! Agora o almoço pode existir.', 'The pearly kind! Now lunch can exist.'), T('Crocante. Quase perdi um dente. Perfeita!', 'Crunchy. Nearly lost a tooth. Perfect!')],
    bad: [T('Meia saca ficou pras galinhas da rua, foi?', 'Did the street hens get half the sack?')],
    bye: [
      T('Casa sem farinha não é casa, é só parede. Agora sim: chama o povo pro almoço!', "A home without farinha is just walls. Now we're talking: call everyone to lunch!"),
      T('Do Uarini, da ovinha, sem faltar um grão. Eu contei. ...Tá, não contei, mas senti.', "From Uarini, the pearly kind, not a grain missing. I counted. ...Fine, I didn't, but I can feel it."),
    ],
    sorry: [T('Com esse rastro de farinha na rua, nem o Curupira consegue fazer alguém se perder.', 'With that trail of farinha down the road, not even the Curupira could get anybody lost.')],
  },
  {
    id: 'frutas', kind: 'feira', cargo: 'frutas', name: T('Frutas da terra', 'Local fruit'),
    titles: [T('Tucumã, cupuaçu e companhia', 'Tucumã, cupuaçu and friends')],
    from: ['mercado', 'francesa', 'banca', 'macurany', 'parananema'], to: ['flau', 'acaiteria', 'cafe', 'hospital', 'cantagalo', 'house', 'sobrado'], n: [2, 5], stops: 2, reach: [110, 420], far: 700, tags: [], pay: 1.08, fame: 1.05,
    good: [T('Cheirou a cupuaçu até na outra rua!', 'I could smell the cupuaçu from the next street!')],
    bad: [T('Virou suco antes do liquidificador.', 'It was juice before it met the blender.')],
    bye: [
      T('Cupuaçu, tucumã e taperebá na mesma caixa! Minha cozinha acaba de virar perfumaria.', 'Cupuaçu, tucumã and taperebá in one crate! My kitchen just turned into a perfume shop.'),
      T('Com esse cupuaçu eu faço creme, faço bombom e faço as pazes com a minha irmã.', "With this cupuaçu I'll make cream, make sweets and make peace with my sister."),
    ],
    sorry: [T('O cupuaçu abraçou o tucumã com força demais. Vou servir de salada e dizer que era a ideia.', "The cupuaçu hugged the tucumã a bit too hard. I'll serve it as fruit salad and say it was the plan.")],
  },
  {
    id: 'verdura', kind: 'feira', cargo: 'verdura', name: T('Cheiro-verde', 'Fresh herbs'),
    titles: [T('Cheiro-verde ainda com orvalho', 'Herbs with the dew still on'), T('Cebolinha, coentro e couve', 'Chives, coriander and kale')],
    from: ['parananema', 'parananema', 'aninga', 'macurany'], to: ['mercado', 'peixaria', 'tacaca', 'kikao', 'house', 'sobrado'], n: [2, 5], stops: 2, reach: [90, 360], far: 1000, keep: 'fresh', decay: 0.003, tags: ['fresh'], pay: 1.1, fame: 1.2, time: 1.1,
    good: [T('Senti o cheiro quando tu virou a esquina!', 'I smelled it when you turned the corner!'), T('Agora sim o caldo tem futuro.', 'Now the broth has a future.')],
    bad: [T('Isso era verde quando saiu de lá?', 'Was this green when it left?')],
    bye: [
      T('Cheiro-verde é que nem fofoca: ou chega fresco, ou ninguém quer. Esse ainda tá com orvalho!', 'Herbs are like gossip: fresh, or nobody wants them. These still have the dew on!'),
      T('Sem coentro, caldeirada é só um peixe tomando banho. Agora sim, bora pra panela!', 'Without coriander, fish stew is just a fish taking a bath. Now we can start cooking!'),
    ],
    sorry: [T('Murchou, mas eu também murchei de tanto esperar. Vai pro caldo, que lá dentro ninguém repara.', 'It wilted, but so did I, waiting. Into the broth it goes: nobody will notice in there.')],
  },
  {
    id: 'castanha', kind: 'feira', cargo: 'castanha', name: T('Castanha do Macurany', 'Macurany Brazil nuts'),
    titles: [T('Castanha na lata', 'Brazil nuts by the tin'), T('Caiu do pé, errou a cabeça', 'Fell from the tree, missed the head')],
    from: ['macurany'], to: ['mercado', 'porto', 'aeroporto', 'cafe', 'house', 'sobrado'], n: [2, 4], stops: 2, reach: [100, 380], far: 780, tags: ['heavy'], pay: 1.1, fame: 1.2, time: 1.1,
    good: [T('Essa é da boa! Agora só falta quem quebre.', 'The good stuff! Now I just need someone to crack them.')],
    bad: [T('Metade ficou na estrada. As cutias agradecem.', 'Half of it stayed on the road. The agoutis say thanks.')],
    bye: [
      T('Castanheira leva mais de dez anos pra dar fruto. Tu levou dez minutos. Vou plantar motocar.', "A Brazil nut tree takes over ten years to bear fruit. You took ten minutes. I'm planting motocars."),
      T('Vou fazer bombom de castanha com cupuaçu. Vendo dez e como vinte: é negócio de família.', "I'll make nut and cupuaçu sweets. I sell ten and eat twenty: it's a family business."),
    ],
    sorry: [T('O ouriço cai lá do alto e não racha. Contigo rachou tudo. Quer trabalhar no castanhal?', 'The pods fall from way up there and never crack. With you, they all did. Want a job at the grove?')],
  },

  // ---- something to drink
  {
    id: 'agua', kind: 'bebida', cargo: 'galao', name: T('Garrafão de água', 'Drinking water'),
    titles: [T('Garrafão cheio na porta', 'Full water jugs to the door'), T('Vinte litros de paz', 'Twenty litres of peace'), T('O bebedouro secou', 'The water cooler ran dry')],
    from: ['goela', 'goela', 'gelo'], to: ['house', 'house', 'sobrado', 'campinho', 'curral_garantido', 'curral_caprichoso', 'aninga'], n: [2, 6], stops: 3, reach: [100, 300], far: 760, tags: ['heavy', 'rolls'], pay: 1.1, fame: 1.05, time: 1.05,
    good: [T('Chegou a água! Com esse calor, já bebi metade.', 'Water! In this heat, I drank half already.')],
    bad: [T('Garrafão mais vazio que a minha carteira.', 'This jug is emptier than my wallet.')],
    bye: [
      T('Moro na beira do maior rio do mundo e tava com sede. Valeu por resolver essa vergonha.', 'I live by the biggest river in the world and I was thirsty. Thanks for ending the embarrassment.'),
      T('Vinte litros! O primeiro copo é teu, o segundo é da planta e o resto a gente negocia.', 'Twenty litres! The first glass is yours, the second is for the plant, and the rest is negotiable.'),
      T('Agora me ajuda a virar no bebedouro? Da última vez eu errei a boca e tomei banho de roupa e tudo.', 'Help me tip it onto the cooler? Last time I missed the hole and had a shower with my clothes on.'),
    ],
    sorry: [
      T('Vinte litros? Aqui tem uns doze, mais oito de emoção.', 'Twenty litres? I count twelve, plus eight of excitement.'),
      T('Vi um garrafão rolando sozinho ali na esquina. Diz que não era o meu. ...Era o meu, né?', "I saw a jug rolling around the corner all by itself. Tell me it wasn't mine. ...It was mine, wasn't it?"),
    ],
  },
  {
    id: 'cerveja', kind: 'bebida', cargo: 'engradado', icon: 'cerveja', level: 2, name: T('Engradado de cerveja', 'Crate of beer'),
    titles: [T('Engradado pro churrasco', 'A crate for the barbecue'), T('Vinte e quatro, contadas', 'Twenty-four, counted'), T('A Penúltima da festa', 'The last but one of the party')],
    from: ['goela', 'goela', 'gelo', 'mercado', 'porto'], to: ['cantagalo', 'cantagalo', 'peixaria', 'kikao', 'praca_bois', 'curral_garantido', 'curral_caprichoso', 'bumbodromo', 'house', 'sobrado'], n: [1, 5], stops: 2, reach: [120, 420], far: 760, tags: ['fragile', 'heavy'], pay: 1.2, fame: 1.15, time: 1.12,
    good: [T('Vinte e quatro! ...Ou vinte e três. Tá ótimo!', 'Twenty-four! ...Or twenty-three. Close enough!'), T('Ouvi o tlim-tlim da esquina. Que música bonita!', 'I heard the clinking from the corner. What a lovely tune!')],
    bad: [T('Eu pedi uma grade, veio um mosaico.', 'I ordered a crate and got a mosaic.')],
    // The driver is a kid: the beer belongs to the grown-ups, and everybody says so.
    bye: [
      T('Chama Penúltima porque a última ninguém nunca viu. Pra ti tem guaraná, que quem dirige só bebe guaraná!', "It's called Penúltima, “last but one”: nobody has ever seen the last. There's guaraná for you! Drivers only drink guaraná."),
      T('Contei as tampinhas duas vezes e deu número diferente. Agora vai, {curumim|cunhantã}, que essa festa é de gente velha!', 'I counted the caps twice and got two different numbers. Now off you go, kid, this is a party for old people!'),
    ],
    sorry: [T('A rua tá cheirando a Festival e esta grade tá leve demais. Nem precisa explicar: eu ouvi daqui.', 'The road smells like the Festival and this crate is far too light. No need to explain: I heard it from here.')],
  },

  // ---- gas for whoever is off the depot's rounds
  {
    id: 'gas_interior', kind: 'gas', cargo: 'botijao', name: T('Gás pro interior', 'Gas for the countryside'),
    titles: [T('Acabou o gás e a lenha', 'Out of gas and firewood'), T('Gás na estrada de barro', 'Gas down the dirt road')],
    from: ['deposito_gas'], to: ['aninga', 'parananema', 'macurany', 'cantagalo'], n: [2, 4], stops: 2, reach: [150, 760], tags: ['fragile', 'rolls'], pay: 1.12, fame: 1.25, time: 1.2,
    good: [T('Já tava cozinhando na lenha! Fica pro almoço.', 'I was back to firewood! Stay for lunch.')],
    bad: [T('Veio pulando desde a cidade, né? Deixa longe da galinha.', 'Bounced all the way from town, did it? Keep it away from the hens.')],
    bye: [
      T('Aqui o gás só vem quando quer. Hoje quis, e em boa companhia. Leva uma galinha! ...Tá, leva um ovo.', 'Out here the gas comes when it feels like it. Today it did, in good company. Take a hen! ...Fine, take an egg.'),
      T('Meu sangue é vermelho, mas fogo de fogão eu prefiro azul. Não conta pra ninguém!', 'My blood runs red, but I like my stove flame blue. Not a word to anybody!'),
    ],
    sorry: [T('Com essa estrada e essa tua pressa, o botijão chegou mais cansado que eu. Vou atar uma rede pra ele.', "With that road and your hurry, the canister got here more tired than I am. I'll hang up a hammock for it.")],
  },

  // ---- parcels with a story
  {
    id: 'aviao', kind: 'express', cargo: 'caixa', name: T('Encomenda do avião', 'Air parcel'),
    titles: [T('Chegou no voo de Manaus', 'Fresh off the Manaus flight'), T('Veio de avião, termina de motocar', 'Came by plane, finishes by motocar')],
    from: ['aeroporto'], to: ['shop', 'shop', 'sobrado', 'house', 'mercado', 'hospital', 'chiado'], n: [1, 2], reach: [260, 620], far: 760, tags: ['urgent'], pay: 1.12, fame: 1.15, time: 0.92,
    good: [T('Comprei mês passado! Já tinha até esquecido o que era.', "I bought this last month! I'd forgotten what it was.")],
    bad: [T('Cruzou o Amazonas inteirinha e amassou na minha rua?', 'It crossed the whole Amazon and got crushed on my street?')],
    bye: [
      T('Uma hora de voo, três dias parada no balcão e três minutos contigo. Quem devia ter asa era tu.', 'One hour in the air, three days on a counter and three minutes with you. You should be the one with wings.'),
      T('É o meu ventilador novo! Agora calor eu só passo no dia que chegar a conta de luz.', "It's my new fan! From now on I'll only sweat on the day the power bill comes."),
    ],
    sorry: [T('Na etiqueta tá escrito “frágil” em três línguas. Faltou em motocarês.', 'The label says “fragile” in three languages. None of them was motocar.')],
  },
  {
    id: 'mala', kind: 'express', cargo: 'mala', name: T('Mala esquecida', 'Forgotten suitcase'),
    titles: [T('A mala ficou, o dono não', "The suitcase stayed, its owner didn't"), T('Segura esse avião!', 'Hold that plane!')],
    from: ['porto', 'cantagalo'], to: ['aeroporto'], n: [1, 2], reach: [260, 700], tags: ['urgent'], pay: 1.15, fame: 1.2, time: 0.85,
    good: [T('O piloto esperou. Disse que é a última vez. É a quinta.', "The pilot waited. He says it's the last time. It's the fifth.")],
    bad: [T('Decolou agorinha. Quer a mala de lembrança?', 'It just took off. Want the suitcase as a souvenir?')],
    bye: [
      T('Minha mala! É só farinha, tucumã e saudade, mas é tudo o que eu tô levando daqui.', "My suitcase! It's only farinha, tucumã and longing, but it's everything I'm taking from here."),
      T('Avião faz a gente esperar e mala a gente esquece. Agora, gente que traz correndo, só aqui mesmo.', 'Planes keep you waiting and suitcases get left behind. Somebody who comes running with yours? Only here.'),
    ],
    sorry: [T('Saiu de casa fechada e chegou aberta. Igual a mim quando vou embora desta ilha.', 'It left home shut and arrived wide open. Same as me, whenever I leave this island.')],
  },
  {
    id: 'achado', kind: 'express', cargo: 'caixa', name: T('Achados e perdidos', 'Lost and found'),
    titles: [T('Um pé de chinelo (o esquerdo)', 'One flip-flop (the left one)'), T('Dentadura esquecida na rede', 'Dentures left in the hammock')],
    from: ['cantagalo'], to: ['house', 'sobrado', 'shop'], n: [1, 1], reach: [220, 600], tags: ['urgent'], pay: 1.12, fame: 1.15, time: 0.9,
    good: [T('Jurei que tinha sido o boto!', 'I swore the river dolphin took it!')],
    bad: [T('Pensando bem, joga no lago de novo.', 'On second thought, throw it back in the lake.')],
    bye: [
      T('Perdi isso no balneário, junto com a minha vergonha. A vergonha, se tu achar, pode ficar.', 'I lost this at the lake, together with my dignity. If you find the dignity, keep it.'),
      T('Prometi três pulinhos pra São Longuinho se isso aparecesse. Licença. Um... dois... ai, meu joelho!', 'I promised Saint Longinus three little hops if this turned up. Excuse me. One... two... ow, my knee!'),
    ],
    sorry: [T('No fundo do lago tava mais inteiro. Vou te falar: os peixes têm mais cuidado.', 'It was in better shape at the bottom of the lake. I tell you, the fish are more careful.')],
  },
  {
    id: 'correio', kind: 'express', cargo: 'caixa', name: T('Encomenda pro interior', 'Parcel for the countryside'),
    titles: [T('Endereço: depois da mangueira, pergunta', 'Address: past the mango tree, then ask'), T('Veio de recreio, vai de motocar', 'Came by riverboat, goes by motocar')],
    from: ['porto', 'mercado'], to: ['aninga', 'parananema', 'macurany'], n: [1, 3], stops: 2, reach: [200, 840], tags: ['urgent'], pay: 1.12, fame: 1.2, time: 0.95,
    good: [T('Tu achou! O carteiro desistiu em 2009.', 'You found us! The postman gave up in 2009.')],
    bad: [T('Chegou mais barro que encomenda.', 'More mud than parcel arrived.')],
    bye: [
      T('Encomenda aqui é festa: vem compadre, vem cachorro, vem o padre. Não abre ainda! Falta a vovó.', "A parcel is an event out here: neighbours, dogs, the priest. Don't open it yet! Grandma is missing."),
      T('Seis pessoas te ensinaram o caminho e tu chegou assim mesmo. Isso que é talento!', "Six people gave you directions and you still found the place. Now that's talent!"),
    ],
    sorry: [T('A estrada é ruim, eu sei. Mas essa caixa tá igualzinha a ela, buraco por buraco.', 'The road is bad, I know. But this box looks just like it, pothole for pothole.')],
  },
  {
    id: 'uniforme', kind: 'express', cargo: 'mala', name: T('Uniforme do time', 'Team kit'),
    titles: [T('Onze pares de meião (cuidado)', 'Eleven pairs of football socks (careful)'), T('Roupa suja se lava longe', 'Dirty laundry gets washed far away')],
    from: ['campinho'], to: ['house', 'house', 'sobrado'], n: [1, 2], reach: [220, 560], tags: ['urgent'], pay: 1.1, fame: 1.1, time: 0.95,
    good: [T('Deixa aí fora. MAIS longe. Mais! Aí, pronto.', 'Leave it outside. FURTHER. Further! There, perfect.')],
    bad: [T('Demorou tanto que o meião veio andando.', 'You took so long the socks walked here.')],
    bye: [
      T('Onze camisas, onze meiões e nenhum gol. Vou lavar com sal grosso, que esse time tá é panema.', "Eleven shirts, eleven pairs of socks and not one goal. I'll wash them in rock salt: this team is jinxed."),
      T('Tu trouxe isso nesse calor sem tampar o nariz? Vou te indicar pra uma medalha.', "You drove that here in this heat without holding your nose? I'm putting you up for a medal."),
    ],
    sorry: [T('O cheiro já veio do campinho. A marca de pneu na camisa dez, não.', "The smell came from the pitch. The tyre mark on the number ten shirt didn't.")],
  },
  {
    id: 'batucada', kind: 'express', cargo: 'tamborBatucada', name: T('Tambor da Batucada', 'Batucada drums'),
    titles: [T('A Batucada vai tocar fora', 'The Batucada has a gig')],
    from: ['curral_garantido'], to: ['galpao_garantido', 'bumbodromo', 'aeroporto', 'aeroporto', 'aninga'], n: [1, 3], reach: [180, 560], tags: ['fragile'], pay: 1.15, fame: 1.2, time: 1.05,
    ...DRUMS,
  },
  {
    id: 'marujada', kind: 'express', cargo: 'tamborMarujada', name: T('Tambor da Marujada', 'Marujada drums'),
    titles: [T('A Marujada vai tocar fora', 'The Marujada has a gig')],
    from: ['curral_caprichoso'], to: ['galpao_caprichoso', 'bumbodromo', 'cantagalo', 'cantagalo', 'macurany'], n: [1, 3], reach: [180, 560], tags: ['fragile'], pay: 1.15, fame: 1.2, time: 1.05,
    ...DRUMS,
  },
  {
    id: 'fantasia', kind: 'express', cargo: 'caixa', name: T('Fantasia de última hora', 'Last-minute costume'),
    titles: [T('Falta só a pena (e a cola)', 'Just the feathers missing (and the glue)'), T('O ensaio é hoje!', 'Rehearsal is today!')],
    from: ['costura'], to: ['curral_garantido', 'curral_caprichoso', 'galpao_garantido', 'galpao_caprichoso', 'bumbodromo'], n: [1, 3], stops: 2, reach: [140, 820], tags: ['urgent'], pay: 1.1, fame: 1.2, time: 0.9,
    good: [T('Serviu! Nem parece que foi costurada no escuro.', "It fits! You'd never know it was sewn in the dark.")],
    bad: [T('Era pra ser uma arara. Virou pombo.', "It was meant to be a macaw. It's a pigeon now.")],
    bye: [
      T('Faltava uma hora, uma pena e juízo. A pena tu trouxe. O resto a gente improvisa.', "We were short of an hour, a feather and common sense. You brought the feather. We'll improvise the rest."),
      T('A arquibancada vê o brilho. Eu vejo a linha, a cola quente e quem trouxe correndo. Valeu!', 'The stands see the sparkle. I see the thread, the hot glue and who came running with it. Thank you!'),
    ],
    sorry: [T('Pena torta, brilho no chão e cola molhada. Se perguntarem, é conceito.', "Bent feathers, glitter on the floor and wet glue. If anybody asks, it's a concept.")],
  },
  {
    id: 'tv', kind: 'express', cargo: 'tv', name: T('TV consertada', 'Mended TV'),
    titles: [T('TV consertada (quase)', 'Mended TV (nearly)'), T('Hoje tem jogo!', 'The match is on today!')],
    from: ['chiado'], to: ['house', 'sobrado', 'cantagalo', 'curral_caprichoso', 'praca_bois'], n: [1, 2], stops: 2, reach: [160, 480], tags: ['fragile'], pay: 1.15, fame: 1.15, time: 1.15,
    good: [T('Pegou! Só um canal, mas é o do Festival.', 'It works! Only one channel, but it is the Festival one.')],
    bad: [T('Agora ela chia dos dois lados.', 'Now it hisses on both sides.')],
    bye: [
      T('Hoje tem novela, tem jogo e tem a rua inteira na frente dessa tela. Traz a tua cadeira de casa!', 'Tonight: the soap, the match and the whole street in front of this screen. Bring your own chair!'),
      T('Três semanas sem novela! A gente teve que conversar um com o outro. Somos gente boa, sabia?', "Three weeks without the soap! We had to talk to each other. Turns out we're nice people."),
    ],
    sorry: [T('Liguei e só dá chuvisco. Deixa ligada assim mesmo: nesse calor, refresca.', 'I switched it on and all I get is snow. Leave it on: in this heat, it helps.')],
  },
  {
    id: 'som', kind: 'express', cargo: 'caixaSom', name: T('Caixa de som', 'Loudspeaker'),
    titles: [T('Som pra festa', 'Sound for the party')],
    from: ['chiado'], to: ['cantagalo', 'cantagalo', 'praca_bois', 'curral_caprichoso', 'macurany'], n: [1, 2], reach: [160, 480], tags: ['heavy'], pay: 1.15, fame: 1.15, time: 1.15,
    good: [T('Testando, um, dois... o vizinho já acordou. Perfeito!', 'Testing, one, two... the neighbour is up. Perfect!')],
    bad: [T('Só sai grave. E fumaça.', 'Only bass comes out. And smoke.')],
    bye: [
      T('Com essa caixa a festa vai ser ouvida em Nhamundá. Se reclamarem, eu não escuto.', "With this speaker they'll hear the party in Nhamundá. If they complain, I won't hear them."),
      T('Agora vai! A última festa foi no gogó, e a gente passou uma semana falando por mímica.', 'At last! We sang the whole of the last party, and spent a week talking in mime.'),
    ],
    sorry: [T('Agora ela só toca uma nota. Tudo bem: dá pra fazer um brega inteiro com isso.', 'Now it only plays one note. Never mind: you can get a whole brega song out of that.')],
  },

  // ---- fresh fish
  {
    id: 'peixe', kind: 'fish', cargo: 'caixaPeixe', name: T('Peixe fresco', 'Fresh fish'),
    titles: [T('Tambaqui fresco', 'Fresh tambaqui'), T('Jaraqui pro almoço', 'Jaraqui for lunch')],
    from: ['mercado', 'francesa', 'porto', 'cantagalo'], to: ['peixaria', 'shop', 'sobrado'], n: [2, 5], reach: [200, 460], keep: 'fresh', decay: 0.009, tags: ['fresh'], pay: 1.18, fame: 1.15,
    bye: [
      T('Espia o olho desse peixe: tá mais acordado que eu! Vai pra brasa com limão e respeito.', "Look at that eye: this fish is more awake than I am! Onto the coals, with lime and respect."),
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
    from: ['tacaca'], to: ['house', 'sobrado', 'praca_bois', 'praca_cristo', 'curral_garantido', 'oficina', 'aeroporto'], n: [1, 3], reach: [120, 420], keep: 'hot', decay: 0.0065, tags: ['hot', 'level'], pay: 1.24, fame: 1.25,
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
    from: ['piracuizeira', 'piracuizeira', 'peixaria'], to: ['shop', 'sobrado', 'oficina', 'galpao_garantido', 'galpao_caprichoso', 'bumbodromo', 'aeroporto'], n: [1, 4], reach: [140, 440], keep: 'hot', decay: 0.0055, tags: ['hot'], pay: 1.18, fame: 1.15,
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
    from: ['flau'], to: ['campinho', 'praca_bois', 'praca_bois', 'praca_cristo', 'curral_garantido', 'curral_caprichoso', 'cantagalo', 'house'], n: [1, 4], reach: [140, 460], far: 500, keep: 'cold', decay: 0.0085, tags: ['cold'], pay: 1.24, fame: 1.25,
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
    from: ['cafe'], to: ['hospital', 'hospital', 'porto', 'oficina', 'galpao_caprichoso', 'posto_centro', 'aeroporto', 'shop'], n: [1, 4], reach: [140, 460], far: 540, keep: 'hot', decay: 0.005, tags: ['hot'], pay: 1.2, fame: 1.2,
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
    from: ['francesa', 'francesa', 'aninga', 'macurany'], to: ['acaiteria', 'shop'], n: [3, 6], reach: [220, 560], far: 800, tags: ['fragile'], pay: 1.25, fame: 1.4, time: 1.05,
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
