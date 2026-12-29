/** Static game design data: jobs, upgrades, levels, story. Balance lives here. */
import type { PersonLook, Team } from '../core/contracts';
import type { Txt } from '../core/lang';
import type { CargoKind } from '../vehicle/contracts';
import type { AccessoryDef, HornDef, JobKind, JobKindDef, PaintDef, UpgradeDef } from './types';

const T = (pt: string, en: string): Txt => ({ pt, en });

export const oppositeTeam = (team: Team): Team => team === 'garantido' ? 'caprichoso' : 'garantido';

export const TEAM_INFO = {
  garantido: { name: T('Garantido', 'Garantido'), color: '#e01f26', dark: '#8f0d14', side: T('o lado vermelho', 'the red side'), motto: T('Boi do povão, coração na testa', "The people's ox, heart on its brow"), home: T('na Cidade Garantido', 'at Cidade Garantido'), band: T('a Batucada', 'the Batucada'), movers: T('os Kaçauerés', 'the Kaçauerés') },
  caprichoso: { name: T('Caprichoso', 'Caprichoso'), color: '#1463d8', dark: '#0a2f78', side: T('o lado azul', 'the blue side'), motto: T('Touro negro, estrela na testa', 'The black bull, star on its brow'), home: T('no Curral Zeca Xibelão', 'at Curral Zeca Xibelão'), band: T('a Marujada de Guerra', 'the Marujada de Guerra'), movers: T('os Paikicés', 'the Paikicés') },
} as const;

export const JOBS: Record<JobKind, JobKindDef> = {
  gas: { kind: 'gas', icon: 'gas', color: 0xff8a1f, level: 1, name: T('Gás de cozinha', 'Propane run'), blurb: T('Botijão cheio não gosta de pancada. Várias casas, uma viagem.', 'Full canisters hate bumps. Several homes, one trip.') },
  express: { kind: 'express', icon: 'express', color: 0xffd23c, level: 1, name: T('Encomenda expressa', 'Express parcel'), blurb: T('Carga leve, relógio apertado. Pisa fundo.', 'Light load, tight clock. Floor it.') },
  feira: { kind: 'feira', icon: 'feira', color: 0xa6d13a, level: 1, name: T('Feira do dia', 'Market run'), blurb: T('Pacovã, farinha, fruta. Várias casas esperando o almoço.', 'Plantains, farinha, fruit. Several homes waiting for lunch.') },
  bebida: { kind: 'bebida', icon: 'agua', color: 0x4f9dff, level: 1, name: T('Água e cerveja', 'Water and beer'), blurb: T('Garrafão rola, engradado quebra. Os dois pesam.', 'Water jugs roll, beer crates shatter. Both weigh a ton.') },
  fish: { kind: 'fish', icon: 'fish', color: 0x35c3d6, level: 2, name: T('Peixe fresco', 'Fresh fish'), blurb: T('Perde o frescor a cada segundo. Chegou rápido, pagou mais.', 'Loses freshness every second. Faster means richer.') },
  ice: { kind: 'ice', icon: 'ice', color: 0x9fe4ff, level: 2, name: T('Gelo', 'Ice'), blurb: T('Derrete no sol do Amazonas. Corre ou entrega água.', 'It melts in the Amazon sun. Hurry or deliver water.') },
  lanche: { kind: 'lanche', icon: 'tacaca', color: 0xff9e6b, level: 2, name: T('Quitutes', 'Street food'), blurb: T('Tacacá quente, flau gelado. Os dois odeiam esperar.', 'Hot tacacá, frozen flau. Both hate waiting.') },
  pax: { kind: 'pax', icon: 'pax', color: 0xff4fa0, level: 3, needs: { canopy: 1 }, name: T('Passageiros', 'Passengers'), blurb: T('Cada um com sua pressa. Emoção dá gorjeta, batida tira.', 'Everyone is in a hurry. Thrills earn tips, crashes lose them.') },
  acai: { kind: 'acai', icon: 'acai', color: 0x8d3bd1, level: 4, name: T('Açaí da Francesa', 'Açaí haul'), blurb: T('Paneiro cheio até a boca. Curva brusca, asfalto roxo.', 'Baskets full to the brim. Turn hard and the road goes purple.') },
  race: { kind: 'race', icon: 'race', color: 0xff3b3b, level: 4, name: T('Racha com o contrário', 'Race the other side'), blurb: T('Passa por todos os arcos antes do rival.', 'Clear every gate before your rival does.') },
  tourist: { kind: 'tourist', icon: 'tourist', color: 0x4be08a, level: 5, needs: { canopy: 1 }, name: T('Tour dos turistas', 'Sightseeing tour'), blurb: T('Três paradas, muitas fotos. Dirige macio.', 'Three stops, many photos. Drive smooth.') },
  move: { kind: 'move', icon: 'move', color: 0xc98a4b, level: 6, name: T('Mudança', 'House move'), blurb: T('De uma rede e um ventilador até a casa inteira. Quanto maior a carroceria, maior a mudança.', 'From a hammock and a fan to the whole house. The bigger your bed, the bigger the move.') },
  float: { kind: 'float', icon: 'float', color: 0xffb800, level: 7, needs: { bed: 2 }, name: T('Alegoria', 'Festival float'), blurb: T('Peça gigante e frágil. A cidade inteira olhando.', 'Giant and fragile. The whole town is watching.') },
  boi: { kind: 'boi', icon: 'boi', color: 0xffe36b, level: 8, needs: { bed: 2 }, name: T('O Boi na arena', 'The Ox enters the arena'), blurb: T('É hoje. Leva o teu boi até o Bumbódromo.', 'Tonight. Take your ox to the Bumbódromo.') },
};

export const UPGRADES: UpgradeDef[] = [
  { id: 'engine', icon: '🏍️', name: T('Motor', 'Engine'), desc: T('Velocidade final e arrancada.', 'Top speed and pull.'), tiers: [
    { name: T('125 cansado', 'Tired 125'), effect: T('Tosse mais que anda', 'Coughs more than it moves'), cost: 0 },
    { name: T('150 revisado', 'Rebuilt 150'), effect: T('+12% velocidade', '+12% speed'), cost: 180 },
    { name: T('200 envenenado', 'Tuned 200'), effect: T('+25% velocidade', '+25% speed'), cost: 480 },
    { name: T('250 de rally', 'Rally 250'), effect: T('+38% velocidade', '+38% speed'), cost: 1100 },
    { name: T('300 Turbo Boiúna', 'Boiúna Turbo 300'), effect: T('+55% velocidade', '+55% speed'), cost: 2400 },
  ] },
  { id: 'tires', icon: '🛞', name: T('Pneus', 'Tires'), desc: T('Aderência no asfalto, no barro e na chuva.', 'Grip on tarmac, clay and rain.'), tiers: [
    { name: T('Careca', 'Bald'), effect: T('Reza nas curvas', 'Pray in corners'), cost: 0 },
    { name: T('Misto', 'Dual sport'), effect: T('+12% aderência', '+12% grip'), cost: 140 },
    { name: T('Garra de barro', 'Mud claws'), effect: T('+22%, barro vira asfalto', '+22%, clay feels like tarmac'), cost: 420 },
    { name: T('Competição', 'Racing'), effect: T('+36% aderência', '+36% grip'), cost: 1000 },
  ] },
  { id: 'brakes', icon: '🛑', name: T('Freios', 'Brakes'), desc: T('Para antes da parede.', 'Stop before the wall does it for you.'), tiers: [
    { name: T('Lona gasta', 'Worn drums'), effect: T('Sola do chinelo ajuda', 'Flip-flop assisted'), cost: 0 },
    { name: T('Tambor novo', 'New drums'), effect: T('+25% frenagem', '+25% braking'), cost: 110 },
    { name: T('Disco', 'Disc'), effect: T('+50% frenagem', '+50% braking'), cost: 340 },
    { name: T('Disco duplo', 'Twin disc'), effect: T('+80% frenagem', '+80% braking'), cost: 800 },
  ] },
  { id: 'suspension', icon: '🌀', name: T('Suspensão', 'Suspension'), desc: T('Menos tombo, menos carga quebrada, mais conforto.', 'Fewer rollovers, less broken cargo, more comfort.'), tiers: [
    { name: T('Mola de cama', 'Bed springs'), effect: T('Sente cada pedra', 'Feel every pebble'), cost: 0 },
    { name: T('Reforçada', 'Reinforced'), effect: T('-25% impacto na carga', '-25% cargo shock'), cost: 160 },
    { name: T('A gás', 'Gas shocks'), effect: T('-45% impacto na carga', '-45% cargo shock'), cost: 460 },
    { name: T('Rally', 'Rally'), effect: T('-65% impacto na carga', '-65% cargo shock'), cost: 1050 },
  ] },
  { id: 'tank', icon: '⛽', name: T('Tanque', 'Fuel tank'), desc: T('Mais viagem entre um posto e outro.', 'More trips between fill-ups.'), tiers: [
    { name: T('Original', 'Stock'), effect: T('8 litros', '8 litres'), cost: 0 },
    { name: T('Ampliado', 'Extended'), effect: T('12 litros', '12 litres'), cost: 100 },
    { name: T('Com galão', 'With jerrycan'), effect: T('17 litros', '17 litres'), cost: 280 },
    { name: T('De barco', 'Boat tank'), effect: T('24 litros', '24 litres'), cost: 620 },
  ] },
  { id: 'bed', icon: '📦', name: T('Carroceria', 'Cargo bed'), desc: T('Cabe mais carga, libera frete grande.', 'Carry more, unlock big jobs.'), tiers: [
    { name: T('Madeira curta', 'Short wooden'), effect: T('4 volumes', '4 slots'), cost: 0 },
    { name: T('Chapa de aço', 'Steel plate'), effect: T('6 volumes, libera mudança média', '6 slots, unlocks medium moves'), cost: 220 },
    { name: T('Gaiola larga', 'Wide rack'), effect: T('9 volumes, libera alegoria e mudança grande', '9 slots, unlocks floats and big moves'), cost: 640 },
    { name: T('Cromada de festa', 'Festival chrome'), effect: T('12 volumes, leva a casa inteira, +10% no frete', '12 slots, moves whole houses, +10% pay'), cost: 1500 },
  ] },
  { id: 'straps', icon: '🪢', name: T('Amarração', 'Straps'), desc: T('Segura a carga nas curvas e nos pulos.', 'Holds the load through corners and jumps.'), tiers: [
    { name: T('Corda velha', 'Old rope'), effect: T('Fé e nó cego', 'Faith and a bad knot'), cost: 0 },
    { name: T('Rede elástica', 'Elastic net'), effect: T('+35% segurança', '+35% hold'), cost: 130 },
    { name: T('Cinta catraca', 'Ratchet straps'), effect: T('+75% segurança', '+75% hold'), cost: 380 },
    { name: T('Gaiola de aço', 'Steel cage'), effect: T('+187% segurança', '+187% hold'), cost: 900 },
  ] },
  { id: 'canopy', icon: '⛱️', name: T('Cobertura e bancos', 'Canopy & benches'), desc: T('Libera passageiros e melhora o conforto.', 'Unlocks passengers and comfort.'), tiers: [
    { name: T('Sem cobertura', 'None'), effect: T('Só carga', 'Cargo only'), cost: 0 },
    { name: T('Lona e tábua', 'Tarp & plank'), effect: T('2 passageiros', '2 passengers'), cost: 200 },
    { name: T('Acolchoada', 'Padded'), effect: T('4 passageiros, +conforto', '4 passengers, +comfort'), cost: 520 },
    { name: T('Camarote VIP', 'VIP box'), effect: T('4 passageiros, gorjeta +25%', '4 passengers, +25% tips'), cost: 1250 },
  ] },
  { id: 'guarana', icon: '⚡', name: T('Turbo Guaraná', 'Guaraná Turbo'), desc: T('Manobra enche, Shift solta. Acelera de verdade.', 'Stunts fill it, Shift fires it. A real kick.'), tiers: [
    { name: T('Garrafinha', 'Small bottle'), effect: T('Turbo curto', 'Short boost'), cost: 0 },
    { name: T('Garrafa de 1 L', '1 L bottle'), effect: T('+35% duração', '+35% duration'), cost: 170 },
    { name: T('Garrafa de 2 L', '2 L bottle'), effect: T('+70% duração, +força', '+70% duration, +kick'), cost: 500 },
    { name: T('Pó de Maués', 'Maués powder'), effect: T('+110% duração, força máxima', '+110% duration, full kick'), cost: 1200 },
  ] },
  { id: 'sound', icon: '🔊', name: T('Som', 'Sound system'), desc: T('Toada alta anima o povo e aumenta a gorjeta.', 'Loud toadas hype the crowd and raise tips.'), tiers: [
    { name: T('Radinho', 'Pocket radio'), effect: T('Só tu escuta', 'Only you can hear it'), cost: 0 },
    { name: T('Caixinha', 'Small box'), effect: T('+8% gorjeta', '+8% tips'), cost: 120 },
    { name: T('Caixa de festa', 'Party box'), effect: T('+16% gorjeta', '+16% tips'), cost: 360 },
    { name: T('Paredão', 'Speaker wall'), effect: T('+30% gorjeta', '+30% tips'), cost: 950 },
  ] },
  { id: 'lights', icon: '💡', name: T('Luzes', 'Lights'), desc: T('Enxerga à noite e chama freguês.', 'See at night and attract customers.'), tiers: [
    { name: T('Farol fraco', 'Dim headlight'), effect: T('Vela acesa', 'Basically a candle'), cost: 0 },
    { name: T('Farol e neon', 'Headlight & neon'), effect: T('Farol forte, +5% fama', 'Strong beam, +5% fame'), cost: 150 },
    { name: T('LED de festival', 'Festival LEDs'), effect: T('Tudo aceso, +12% fama', 'Fully lit, +12% fame'), cost: 550 },
  ] },
];

export const PAINTS: PaintDef[] = [
  { id: 'ferrugem', name: T('Ferrugem de fábrica', 'Factory rust'), cost: 0, swatch: ['#8a5a3c', '#5d3b27'] },
  { id: 'vermelho', name: T('Vermelho povão', 'People red'), cost: 80, swatch: ['#d7141a', '#ffffff'] },
  { id: 'azul', name: T('Azul touro', 'Bull blue'), cost: 80, swatch: ['#0f4fc4', '#ffffff'] },
  { id: 'amarelo', name: T('Amarelo tucupi', 'Tucupi yellow'), cost: 80, swatch: ['#ffc21c', '#1b1b1b'] },
  { id: 'verde', name: T('Verde mata', 'Forest green'), cost: 80, swatch: ['#1f8a45', '#f2e6c4'] },
  { id: 'boto', name: T('Boto rosa', 'Pink dolphin'), cost: 220, swatch: ['#ff7fb0', '#fff0f6'] },
  { id: 'onca', name: T('Onça-pintada', 'Jaguar'), cost: 320, swatch: ['#e5a02c', '#2a1a0c'] },
  { id: 'arara', name: T('Arara', 'Macaw'), cost: 320, swatch: ['#e3262b', '#1b6fe0'] },
  { id: 'festival', name: T('Festival', 'Festival'), cost: 480, swatch: ['#7a1fd1', '#ffce2e'] },
  { id: 'ouro', name: T('Ouro de campeão', 'Champion gold'), cost: 1500, swatch: ['#ffcf4a', '#fff3c0'] },
];

export const HORNS: HornDef[] = [
  { id: 'bibi', name: T('Bi-bi', 'Beep beep'), cost: 0 },
  { id: 'boi', name: T('Mugido de boi', 'Ox moo'), cost: 90 },
  { id: 'barco', name: T('Buzina de recreio', 'Riverboat horn'), cost: 180 },
  { id: 'toada', name: T('Refrão de toada', 'Toada riff'), cost: 350 },
];

/**
 * Ornaments for the motocar, out of what the craftspeople of Parintins work with: feathers, seeds, straw, basketry and painted
 * wood. Looks only. Feathers are artificial, as in the festival workshops: selling the real ones is a crime in Brazil. Sacred
 * things, such as the porantim or the tucandeira gloves of the Sateré-Mawé, are not ornaments and stay out of the shop.
 */
export const ACCESSORIES: AccessoryDef[] = [
  { id: 'penas', name: T('Penas no guidão', 'Handlebar plumes'), cost: 60, desc: T('Pena artificial, como manda a lei. A arara continua com as dela.', 'Artificial feathers, as the law requires. The macaws kept theirs.') },
  { id: 'sementes', name: T('Colar de sementes', 'Seed necklace'), cost: 80, desc: T('Açaí, tento e jarina, com anel de tucumã. Dizem que segura olho gordo.', 'Açaí, tento and jarina seeds with a tucumã ring. Said to keep envy away.') },
  { id: 'palha', name: T('Franja de palha', 'Straw fringe'), cost: 95, desc: T('Palha de caranã. Esconde a lama e dança melhor que o passageiro.', 'Caranã palm straw. Hides the mud and dances better than the passengers.') },
  { id: 'paneiro', name: T('Paneiro de arumã', 'Arumã basket'), cost: 120, desc: T('Trançado à mão. Cabe a farinha, a pacovã e a fofoca da feira.', 'Woven by hand. Fits the farinha, the plantains and the market gossip.') },
  { id: 'grafismo', name: T('Faixa de grafismo', 'Grafismo trim'), cost: 150, desc: T('Losangos cor de urucum e jenipapo. Seu Zeca só segurou a lata.', 'Diamonds in urucum red and jenipapo black. Seu Zeca just held the tin.') },
  { id: 'remos', name: T('Par de remos', 'Pair of paddles'), cost: 180, desc: T('Pintados à mão. Se a gasolina acabar na beira do rio, tu já sabe.', 'Painted by hand. If the petrol runs out by the river, you know what to do.') },
  { id: 'testeira', name: T('Testeira de penas', 'Feather brow band'), cost: 220, desc: T('Todo boi leva enfeite na testa. Por que o motocar não?', 'Every ox wears something on its brow. Why not the motocar?') },
  { id: 'arara', name: T('Arara de madeira', 'Wooden macaw'), cost: 280, desc: T('Fica de olho na carga. Até hoje não avisou nada.', 'Keeps an eye on the cargo. Has yet to say a word.') },
  { id: 'leque', name: T('Leque de penas', 'Feather fan'), cost: 450, desc: T('Feito no galpão, com sobra de alegoria e três noites sem dormir.', 'Made in the float workshop out of leftovers and three sleepless nights.') },
];

/** Fame needed to REACH level index+1. */
export const LEVELS: { fame: number; title: Txt }[] = [
  { fame: 0, title: T('{Curumim|Cunhantã} do Frete', 'Freight Kid') },
  { fame: 45, title: T('Ajudante de Motocar', 'Motocar Hand') },
  { fame: 120, title: T('Motocarreir{o|a}', 'Motocar Driver') },
  { fame: 220, title: T('Motocarreir{o|a} Raiz', 'True Motocar Driver') },
  { fame: 350, title: T('Chefe da Praça', 'Boss of the Square') },
  { fame: 510, title: T('{Rei|Rainha} da Rampa', '{King|Queen} of the Ramp') },
  { fame: 700, title: T('Lenda da Ilha', 'Island Legend') },
  { fame: 920, title: T('Motocarreir{o|a} do Festival', 'Festival Driver') },
];
export const MAX_LEVEL = LEVELS.length;

/** Multipliers except for grace, the seconds allowed after a deadline. */
export const DIFFICULTY = {
  normal: { time: 1, grace: 35, damage: 1, shock: 1, discomfort: 1, decay: 1, rival: 1 },
  hard: { time: 0.82, grace: 20, damage: 1.6, shock: 1.25, discomfort: 1.25, decay: 1.15, rival: 1.06 },
} as const;

/** The tow truck brings petrol, for a price, when the tank (0..1) is below this. Otherwise it only pulls the motocar out. */
export const RESCUE = { below: 0.06, price: 25 };

export type Speaker = 'avo' | 'zeca' | 'socorro' | 'nazare' | 'rival' | 'pajé' | 'capitao' | 'mano' | 'radio' | 'boi';
export const SPEAKERS: Record<Speaker, { name: Txt; color: string; face: string }> = {
  avo: { name: T('Vovô', 'Grandpa'), color: '#7bd5b0', face: '👴🏽' },
  zeca: { name: T('Seu Zeca', 'Seu Zeca'), color: '#ffb52e', face: '👨🏽‍🔧' },
  socorro: { name: T('Dona Socorro', 'Dona Socorro'), color: '#35c3d6', face: '👩🏽‍🍳' },
  nazare: { name: T('Tia Nazaré', 'Tia Nazaré'), color: '#ff8a5c', face: '👵🏽' },
  rival: { name: T('Tonho Trovão', 'Tonho Trovão'), color: '#c0c7d0', face: '😎' },
  pajé: { name: T('Pajé Uirá', 'Shaman Uirá'), color: '#7be07b', face: '🪶' },
  capitao: { name: T('Capitão Jaraqui', 'Captain Jaraqui'), color: '#8fc7ff', face: '👨🏽‍✈️' },
  mano: { name: T('Mano do Açaí', 'Açaí Mano'), color: '#b56bff', face: '🧑🏽' },
  radio: { name: T('Rádio Alvorada da Ilha', 'Island Morning Radio'), color: '#ffd23c', face: '📻' },
  boi: { name: T('O Boi', 'The Ox'), color: '#ffffff', face: '🐂' },
};

/** Anybody who is not part of the story, with a face to match the person in the street. */
export interface Guest {
  name: string;
  look: PersonLook;
  color: string;
  /** Not amused. */
  cross?: boolean;
}

export interface Line {
  who: Speaker | Guest;
  text: Txt;
}

export interface StoryMission {
  id: string;
  kind: JobKind;
  /** Fame level that makes it appear. */
  level: number;
  title: Txt;
  brief: Line[];
  outro: Line[];
  pay: number;
  fame: number;
  /** One item per door; the last stop leads straight into the next errand. */
  pedal?: { from: string; to: string[]; cargo: CargoKind };
  epilogue?: 'arara' | 'mel' | 'carreata' | 'agua' | 'bingao';
}

/** Before the fame ladder. The original story indices remain valid in existing saves. */
export const PROLOGUE: StoryMission[] = [
  { id: 'pedal1', kind: 'express', level: 1, title: T('A primeira pedalada', 'The first ride'), pay: 10, fame: 4,
    pedal: { from: 'catedral', to: ['mercado'], cargo: 'caixa' },
    brief: [
      { who: 'avo', text: T('{Curumim|Cunhantã}, esse triciclo é teu. Foi nele que eu fiz meu primeiro frete aqui em Parintins.', 'This tricycle is yours, kid. I rode it on my very first delivery in Parintins.') },
      { who: 'avo', text: T('Três fretes no pedal e te dou a chave do meu motocar. Combinado?', 'Finish three jobs on the tricycle and I’ll give you the keys to my motocar. Deal?') },
      { who: 'avo', text: T('Pega as bandeirinhas na praça da Catedral e entra pelo portão do meio do Mercado. Segue o mapa e para nos círculos.', 'Pick up the bunting at Cathedral Square and ride through the Market’s middle gate. Follow the map and stop in each circle.') },
    ],
    outro: [{ who: 'avo', text: T('Um frete! Já tão pendurando as bandeirinhas. E tu nem precisou descer pra empurrar!', 'One down! They’re already hanging the bunting. And you didn’t even have to get off and push!') }] },
  { id: 'pedal2', kind: 'feira', level: 1, title: T('Duas caixas, duas paradas', 'Two crates, two stops'), pay: 16, fame: 6,
    pedal: { from: 'mercado', to: ['peixaria', 'cafe'], cargo: 'frutas' },
    brief: [
      { who: 'socorro', text: T('Já que tá no Mercado, pega duas caixas de fruta. Uma pra minha peixaria, a outra pro café.', 'While you’re at the Market, grab two fruit crates. One for my fish restaurant, one for the café.') },
      { who: 'avo', text: T('Freia antes da curva. Goiaba que chega amassada vira suco de graça!', 'Brake before the turn. Bruise those guavas and you’ll be giving away free juice!') },
    ],
    outro: [{ who: 'avo', text: T('Dois fretes! Tô aqui na oficina com o Zeca. Escuta só o ronco desse motor...', 'Two down! I’m at the workshop with Zeca. You should hear this engine purr…') }] },
  { id: 'pedal3', kind: 'lanche', level: 1, title: T('Café pra oficina', 'Breakfast for the workshop'), pay: 14, fame: 5,
    pedal: { from: 'cafe', to: ['oficina'], cargo: 'caboquinho' },
    brief: [
      { who: 'zeca', text: T('Esse ronco é da barriga do teu avô! Traz uma bandeja de x-caboquinho do café pra oficina.', 'That rumble is your grandpa’s stomach! Bring a tray of x-caboquinho sandwiches from the café to the workshop.') },
      { who: 'avo', text: T('Vem com calma que a chave tá guardada. O sanduíche é que tá esfriando!', 'Take it easy, the keys aren’t going anywhere. Those sandwiches are getting cold, though!') },
    ],
    outro: [{ who: 'avo', text: T('Três fretes, promessa cumprida. Toma a chave. Agora o motocar é teu!', 'Three jobs, just like we agreed. Here are the keys. The motocar is yours now!') }] },
];

/**
 * One mission per level until the Festival, then the epilogue. `{boi}` is the player's ox, `{cor}` its colour, `{casa}` where it rehearses, `{banda}` who drums
 * for it and `{turma}` who pushes its floats. Whoever speaks to the driver, or about the driver, needs both forms,
 * such as "{meu filho|minha filha}" (see core/lang.ts).
 */
export const STORY: StoryMission[] = [
  { id: 's1', kind: 'gas', level: 1, title: T('O primeiro gás', 'First gas run'), pay: 60, fame: 46,
    brief: [
      { who: 'zeca', text: T('{Curumim|Cunhantã}, esse motocar era do teu avô. Tá velho, mas tem alma.', "Kid, this motocar was your grandpa's. She's old, but she's got soul.") },
      { who: 'zeca', text: T('O Festival tá chegando. Quem tiver fama leva o {boi} pra arena. Quem não tiver, vê da arquibancada.', 'The Festival is coming. Whoever earns the fame carries {boi} into the arena. Everyone else watches from the stands.') },
      { who: 'zeca', text: T('Entra no pátio do depósito e pega os botijões na plataforma. Devagar nas lombadas!', 'Drive into the depot yard and pick up the canisters at the loading bay. Easy on the speed bumps!') },
    ],
    outro: [{ who: 'zeca', text: T('Égua, chegou inteiro! Toma tua parte. Vai juntando uns trocados pra gente dar um trato nessa máquina.', 'Égua, it arrived in one piece! Here is your cut. Save up and upgrade this machine at the shop.') }] },
  { id: 's2', kind: 'fish', level: 2, title: T('Pirarucu do almoço', 'Lunchtime pirarucu'), pay: 110, fame: 40,
    brief: [
      { who: 'socorro', text: T('{Meu filho|Minha filha}, desce a rampa do porto. Tem um pirarucu do teu tamanho lá no flutuante!', 'Honey, head down the port ramp. There’s a pirarucu your size waiting on the floating dock!') },
      { who: 'socorro', text: T('O restaurante enche meio-dia. Peixe parado estraga, então voa!', 'We fill up at noon. Fish that sits goes bad, so fly!') },
    ],
    outro: [{ who: 'socorro', text: T('Olha o brilho desse bicho! Senta aí que tem caldeirada até o tucupi.', 'Look at that shine! Sit down, there is stew up to your eyeballs.') }] },
  { id: 's3', kind: 'pax', level: 3, title: T('Ensaio no curral', 'Rehearsal night'), pay: 140, fame: 45,
    brief: [
      { who: 'nazare', text: T('Hoje tem ensaio {casa} e a minha galera tá a pé. Tu tem banco nesse motocar, né?', 'There is a rehearsal {casa} tonight and my crew is on foot. You do have benches on that thing, right?') },
      { who: 'nazare', text: T('E se aparecer alguém do contrário, buzina e segue!', 'And if you meet anyone from the other side, honk and keep going!') },
    ],
    outro: [{ who: 'nazare', text: T('Chegamos com emoção! Escuta {banda}: a galera já tá cantando teu nome.', 'What a ride! Hear {banda}? The crowd is already singing your name.') }] },
  { id: 's4', kind: 'race', level: 4, title: T('O contrário', 'The other side'), pay: 200, fame: 55,
    brief: [
      { who: 'rival', text: T('Então é tu {o motocar|a motocarreira} do {boi}? Ouvi dizer que tu freia com a chinela.', 'So you are the {boi} driver? I heard you brake with your flip-flop.') },
      { who: 'rival', text: T('Uma volta pela cidade. Quem perder lava o motocar do outro.', 'One lap around town. Loser washes the winner’s motocar.') },
    ],
    outro: [{ who: 'rival', text: T('Tá, tá... tu te garante. Mas na arena quem ganha é o meu boi!', "Fine, fine... you've got what it takes. But in the arena, my ox wins!") }] },
  { id: 's5', kind: 'tourist', level: 5, title: T('Chegou o recreio', 'The riverboat is in'), pay: 230, fame: 60,
    brief: [
      { who: 'capitao', text: T('Dezoito horas de rio! Desce a rampa do porto e vira à esquerda. A turma tá do lado do barco.', 'Eighteen hours on the river! Drive down the port ramp and turn left. My passengers are beside the boat.') },
      { who: 'capitao', text: T('Três paradas, muita foto. Se alguém derrubar o tacacá, não tem gorjeta.', 'Three stops, lots of photos. If anyone spills their tacacá, no tip.') },
    ],
    outro: [{ who: 'capitao', text: T('Tão encantados! Vão falar de ti lá em Manaus.', 'They are in love! They will talk about you all the way to Manaus.') }] },
  { id: 's6', kind: 'move', level: 6, title: T('Mudança da Tia Nazaré', "Tia Nazaré's big move"), pay: 280, fame: 65,
    brief: [
      { who: 'nazare', text: T('Vou alugar minha casa pro Festival e dormir na minha irmã. Leva minhas coisas?', "I'm renting my house for the Festival and staying with my sister. Will you move my things?") },
      { who: 'nazare', text: T('A geladeira é de 1987 e tem mais personalidade que tu. Cuidado com ela!', 'The fridge is from 1987 and has more character than you. Be careful with her!') },
    ],
    outro: [{ who: 'nazare', text: T('Nem um arranhão! Tu é chibata mesmo, {meu filho|minha filha}.', 'Not a scratch! You really are something, kid.') }] },
  { id: 's7', kind: 'float', level: 7, title: T('A onça vai passar', 'Make way for the jaguar'), pay: 380, fame: 80,
    brief: [
      { who: 'pajé', text: T('Seis meses de isopor, pena e fé. A cabeça da onça precisa chegar inteira na arena.', 'Six months of foam, feathers and faith. The jaguar head must reach the arena whole.') },
      { who: 'pajé', text: T('Ela é larga e pesada. O vento e as curvas não perdoam.', 'She is wide and heavy. Wind and corners show no mercy.') },
    ],
    outro: [{ who: 'pajé', text: T('Sente? Ela já rosna. Agora só falta ele: o {boi}.', 'Feel that? She is already growling. Only one is missing now: {boi}.') }] },
  { id: 's8', kind: 'boi', level: 8, title: T('Noite do Festival', 'Festival night'), pay: 1000, fame: 150,
    brief: [
      { who: 'radio', text: T('BOA NOITE, PARINTINS! Trinta e cinco mil vozes, uma ilha inteira, e falta só o {boi}!', 'GOOD EVENING, PARINTINS! Thirty-five thousand voices, a whole island, and only {boi} is missing!') },
      { who: 'zeca', text: T('Teu avô sonhou com isso a vida toda. Vai lá e faz a arena tremer.', 'Your grandpa dreamed of this his whole life. Go make that arena shake.') },
    ],
    outro: [
      { who: 'radio', text: T('O {boi} ENTROU NA ARENA! E quem trouxe foi {ele: o motocar mais famoso|ela: a motocarreira mais famosa} da ilha!', '{boi} IS IN THE ARENA! And look who brought him: the most famous motocar on the island!') },
      { who: 'zeca', text: T('Agora sim. Descansa, {curumim|cunhantã}. Amanhã tem gás pra entregar.', 'There it is. Rest up, kid. Tomorrow there is gas to deliver.') },
    ] },
  { id: 's9', kind: 'float', epilogue: 'arara', level: 8, title: T('A segunda vida da arara', 'The macaw’s second act'), pay: 480, fame: 85,
    brief: [
      { who: 'pajé', text: T('Tu achou que o trabalho acabava quando o boi saía? Agora a gente desmonta um mundo inteiro!', 'Thought we were done when the ox left? Now we take a whole world apart!') },
      { who: 'pajé', text: T('Busca a arara no Bumbódromo. Faz uma parada na Praça dos Bois pra curuminzada ver e leva ela inteira pro galpão do {boi}.', 'Pick up the macaw at the Bumbódromo. Stop at Praça dos Bois for the kids to see her, then take her intact to the {boi} workshop.') },
      { who: 'avo', text: T('Guarda bem essas penas. O que sobrou da arena vai virar brinquedo na oficina de artesanato.', 'Mind those feathers. The craft workshop is turning leftovers from the arena into toys.') },
    ],
    outro: [
      { who: 'pajé', text: T('De uma arara desse tamanho saem cem ararinhas. A primeira é tua, pra enfeitar o retrovisor!', 'One giant macaw makes a hundred little ones. The first one’s yours for the rear-view mirror!') },
    ] },
  { id: 's10', kind: 'feira', epilogue: 'mel', level: 8, title: T('Ouro do Macurany', 'Macurany gold'), pay: 560, fame: 90,
    brief: [
      { who: 'socorro', text: T('Na estrada do Macurany tem abelha jupará e jandaíra. Sem ferrão, mas espia o preço do mel pra ver se não dói!', 'They keep stingless jupará and jandaíra bees on the Macurany road. The bees don’t sting, but the price of that honey might!') },
      { who: 'socorro', text: T('Busca três caixas de mel na comunidade. Uma pro Café Tucumã Acordado, duas pro Mercado. Não perde nenhum pote no barro!', 'Get three boxes of honey from the community. One for Café Tucumã Acordado, two for the Market. Don’t lose a jar on the dirt road!') },
    ],
    outro: [
      { who: 'socorro', text: T('Veio tudo! Separei um vidro pro teu avô. Ele diz que é pra garganta. E a tapioca dele tem garganta, é?', 'All here! I set aside a jar for Grandpa. He says it’s for his throat. Does his tapioca have a throat too?') },
    ] },
  { id: 's11', kind: 'express', epilogue: 'carreata', level: 8, title: T('Abre alas pro Carmo', 'Lead the Carmo motorcade'), pay: 650, fame: 110,
    brief: [
      { who: 'capitao', text: T('Seis de julho! O Círio Fluvial vem chegando. No porto, a imagem de Nossa Senhora do Carmo passa do barco pro carro da festa.', 'July 6! The river procession is coming in. At the port, the image of Our Lady of Mount Carmel moves from the boat to the festival truck.') },
      { who: 'rival', text: T('Hoje eu faço questão de ir atrás de ti. Pega a caixa de som no flutuante e puxa a carreata até São José Operário.', 'Today I want you out in front. Get the loudspeaker on the floating dock and lead the motorcade to São José Operário Church.') },
      { who: 'avo', text: T('Passa pelos arcos sem parar. Vai no passo da fila, que lá na Nações Unidas a gente espera todo mundo chegar.', 'Drive through the arches without stopping. Keep the convoy together. We’ll wait for everyone at the church on Nações Unidas.') },
    ],
    outro: [
      { who: 'rival', text: T('Chegou até o último da fila! E olha que pela primeira vez tu não precisou disputar a frente comigo.', 'Even the last one made it! And for once you didn’t have to fight me for the lead.') },
      { who: 'avo', text: T('Daqui até a Catedral, o Círio segue a pé pela Avenida da Fé. E quem caminha vai precisar de água.', 'From here the Círio goes on foot along Avenida da Fé to the cathedral. The walkers are going to need water.') },
    ] },
  { id: 's12', kind: 'bebida', epilogue: 'agua', level: 8, title: T('Água pros romeiros', 'Water for the pilgrims'), pay: 520, fame: 95,
    brief: [
      { who: 'nazare', text: T('A carreata acabou. Antes do Círio, vamos abastecer as duas pontas do caminho. Os voluntários já tão com os copos!', 'The motorcade’s over. Before the Círio, let’s stock both ends of the walk. The volunteers have the cups ready!') },
      { who: 'nazare', text: T('Pega quatro garrafões na Goela Seca. Deixa dois em São José e dois na Catedral. Amarra bem que eles adoram passear sozinhos.', 'Pick up four water jugs at Goela Seca. Two for São José and two for the cathedral. Strap them in. They love rolling off on their own.') },
    ],
    outro: [
      { who: 'nazare', text: T('Tinha uma fila pro vermelho e outra pro azul. Aí chegou a sede e virou uma fila só.', 'There was a red queue and a blue one. Then everyone got thirsty and it became a single line.') },
    ] },
  { id: 's13', kind: 'tourist', epilogue: 'bingao', level: 8, title: T('A cartela do Vovô', 'Grandpa’s bingo card'), pay: 800, fame: 120,
    brief: [
      { who: 'avo', text: T('Hoje eu e a Nazaré vamos de passageiros. Busca a gente na barraca do tacacá. Tenho uma cartela pro bingão do arraial!', 'Nazaré and I are your passengers tonight. Pick us up at the tacacá stand. I’ve got a bingo card for the church fair!') },
      { who: 'nazare', text: T('Antes da praça da Catedral, duas fotos: no Bumbódromo, onde tu levou o {boi}, e no Mercado, onde tu chegou de triciclo.', 'Before Cathedral Square, two photos: the Bumbódromo, where you took {boi}, and the Market, where you arrived on a tricycle.') },
      { who: 'avo', text: T('Vai macio, que eu quero sair na foto com a dentadura no lugar.', 'Easy on those turns. I want my teeth in place for the photos.') },
    ],
    outro: [
      { who: 'radio', text: T('Atenção, arraial do Carmo! Na pedra treze... tem gente gritando bingo na primeira fila!', 'Attention, Carmo fair! Number thirteen… somebody in the front row is shouting bingo!') },
      { who: 'nazare', text: T('Foi teu avô. Nem marcou a cartela. Virou ela pra colar as duas fotos no verso!', 'It was Grandpa. He didn’t even mark his card. He was sticking both photos on the back!') },
      { who: 'avo', text: T('Foi aqui nessa praça que te dei o triciclo. Hoje tu me trouxe de volta. Já ganhei meu prêmio, {meu filho|minha filha}.', 'This is the square where I gave you that tricycle. Today you brought me back. I’ve already won my prize, kid.') },
    ] },
];
