/**
 * House moves by size. What fits depends on the bed: each upgrade of it brings the next size, with better pay and more to lose.
 *
 * A new load is one more line in `loads`; a new piece of furniture is a cargo like any other (see goods.ts). Saves never
 * mention either.
 */
import type { Txt } from '../core/lang';
import { CARGO, type CargoKind } from '../vehicle/contracts';
import type { Talk } from './goods';

const T = (pt: string, en: string): Txt => ({ pt, en });

export interface Move extends Talk {
  id: string;
  /** Smallest bed it fits on, as an upgrade tier; `slots` of what goes along must not add up to more than that bed has. */
  bed: 0 | 1 | 2 | 3;
  /** Its size in a word, for the job card. */
  tag: Txt;
  titles: Txt[];
  /** What there is to carry, in the order it is loaded: whatever takes up the most floor goes first, or the bed ends up on top of the fridge. */
  loads: CargoKind[][];
  pay: number;
  fame: number;
  /** More things, more weight, more time. */
  time: number;
}

export const MOVES: Move[] = [
  {
    id: 'pequena', bed: 0, tag: T('mudança pequena', 'small move'), pay: 1.3, fame: 1.4, time: 1.2,
    titles: [T('Um ventilador e um sonho', 'One fan and a dream'), T('Saiu da casa da mãe (de novo)', "Moving out of mum's (again)"), T('Mudança de solteiro', "A bachelor's worldly goods")],
    loads: [['colchao', 'ventilador', 'mala'], ['rede', 'ventilador', 'mala', 'caixa'], ['arCondicionado', 'rede', 'mala'], ['fogao', 'botijao', 'rede'], ['colchao', 'galao', 'ventilador']],
    good: [T('Tudo o que eu tenho na vida, e chegou inteiro!', 'Everything I own, and all in one piece!')],
    bad: [T('Eu já tinha pouco. Agora eu tenho história.', 'I had little to begin with. Now I have a story.')],
    bye: [
      T('Minha vida inteira cabe nesta calçada e ainda sobra lugar pra visita. Volta sábado, que a rede já vai tá armada!', 'My whole life fits on this pavement, with room for guests. Come back on Saturday: the hammock will be up!'),
      T('Minha mãe chorou quando eu saí. Depois pediu o ventilador de volta. Se ela perguntar, tu não me viu.', 'My mum cried when I left. Then she asked for her fan back. If she calls, you never saw me.'),
    ],
    sorry: [T('Saí de casa com pouca coisa e cheguei com menos. Nesse ritmo, semana que vem eu moro numa sacola.', 'I left home with very little and got here with less. At this rate, next week I live in a carrier bag.')],
  },
  {
    id: 'media', bed: 1, tag: T('mudança média', 'medium move'), pay: 1.5, fame: 1.8, time: 1.3,
    titles: [T('Casou, mudou', 'Just married, just moving'), T('Da rua de trás pra rua da frente', 'From the back street to the front street'), T('Enjoou do vizinho', 'Fed up with the neighbour')],
    loads: [['cama', 'ventilador', 'tv', 'mala'], ['geladeira', 'ventilador', 'caixa', 'mala'], ['cama', 'arCondicionado', 'caixa'], ['sofa', 'tv', 'ventilador'], ['colchao', 'fogao', 'botijao', 'caixa']],
    good: [T('Nem riscou! Agora é só brigar por onde fica cada coisa.', 'Not a scratch! Now we just have to argue over where it all goes.')],
    bad: [T('Isso aí era meu ou tu achou na rua?', 'Was that mine, or did you find it on the road?')],
    bye: [
      T('Primeira casa só nossa! Falta cortina, falta quadro e falta juízo. O resto tu trouxe inteirinho.', 'Our very first home! No curtains, no pictures and no sense yet. The rest you brought in one piece.'),
      T('Mudei três ruas pra fugir da fofoca da vizinha. Ela já mandou mensagem perguntando a cor do portão.', 'I moved three streets away from the gossip next door. She has already texted to ask what colour my gate is.'),
    ],
    sorry: [T('Minha sogra falou que mudança de motocar não prestava. O pior de tudo é que agora ela tem razão.', 'My mother-in-law said never to move house by motocar. Worst of all, now she gets to be right.')],
  },
  {
    id: 'grande', bed: 2, tag: T('mudança grande', 'big move'), pay: 1.7, fame: 2.1, time: 1.45,
    titles: [T('Caminhão? Pra quê?', 'A lorry? What for?'), T('Três quartos, uma viagem', 'Three bedrooms, one trip'), T('A família toda e o que é dela', 'The whole family and all it owns')],
    loads: [['cama', 'geladeira', 'fogao', 'ventilador'], ['sofa', 'arCondicionado', 'tv', 'caixa', 'mala'], ['cama', 'geladeira', 'arCondicionado', 'rede'], ['cama', 'fogao', 'botijao', 'tv', 'ventilador', 'caixa'], ['sofa', 'geladeira', 'ventilador', 'rede']],
    good: [T('Disseram que precisava de caminhão. Precisava era de ti!', 'They said I needed a lorry. What I needed was you!')],
    bad: [T('De lá saiu uma casa. Aqui chegou um bazar.', 'A home left the old place. A jumble sale got here.')],
    bye: [
      T('O caminhão cobrava o triplo e só vinha na terça. Tu veio hoje, com a casa nas costas que nem jabuti!', 'The lorry cost three times as much and only came on Tuesdays. You came today, house on your back like a tortoise!'),
      T('A rua inteira saiu pra ver passar. Metade bateu palma, metade perguntou se já era o Festival.', 'The whole street came out to watch you go by. Half of them clapped, half asked if the Festival had started.'),
    ],
    sorry: [T('Eu tinha sala, quarto e cozinha. Agora eu tenho peças. Vou montar uma coisa só e chamar de alegoria.', "I had a living room, a bedroom and a kitchen. Now I have parts. I'll build one thing and call it a float.")],
  },
  {
    id: 'completa', bed: 3, tag: T('casa inteira', 'whole house'), pay: 1.9, fame: 2.4, time: 1.6,
    titles: [T('Mudança com sogra e tudo', 'Mother-in-law and all'), T('A casa inteira, menos as paredes', 'The whole house, minus the walls'), T('Leva tudo, até a campainha', 'Take it all, even the doorbell')],
    loads: [['cama', 'geladeira', 'fogao', 'arCondicionado', 'tv', 'ventilador'], ['sofa', 'geladeira', 'fogao', 'botijao', 'ventilador', 'rede'], ['sofa', 'geladeira', 'arCondicionado', 'tv', 'caixa', 'mala'], ['colchao', 'geladeira', 'fogao', 'arCondicionado', 'ventilador', 'mala', 'rede']],
    good: [T('Contei tudo duas vezes. Tá sobrando uma cadeira!', 'I counted it all twice. There is one chair too many!')],
    bad: [T('Da casa velha só chegou a conta de luz.', 'All that made it from the old house is the power bill.')],
    bye: [
      T('Só faltou trazer as paredes. ...Não, não vai lá buscar! Eu tava brincando. Tu é capaz mesmo.', 'You only left the walls behind. ...No, no, do not go back for them! I was joking. You really would, too.'),
      T('Vinte anos de casa em cima de três rodas! Minha cunhada vai se mudar também. Aí tu cobra o dobro, viu?', 'Twenty years of home on three wheels! My sister-in-law is moving out next. Charge her double, will you?'),
    ],
    sorry: [T('Vinte anos pra montar esta casa, vinte minutos pra desmontar. A estrada tá mais mobiliada que a minha sala.', 'Twenty years to put this home together, twenty minutes to take it apart. The road has more furniture than I do.')],
  },
];

/** Bed slots a load takes up. */
export const slotsOf = (load: readonly CargoKind[]) => load.reduce((n, k) => n + CARGO[k].slots, 0);
