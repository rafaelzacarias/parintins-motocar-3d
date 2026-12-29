/**
 * The last word of every job, said in the same panel as the story. The story has its own (`storyOutro`); everybody
 * else finds it here, by what was delivered, where the ride ended, how it went and what the weather was like. Next to
 * these come the lines of each item on the menu (goods.ts) and of each regular (cast.ts).
 */
import type { Txt } from '../core/lang';
import type { Local } from './cast';
import type { Deck, Rule } from './deck';
import type { Talk } from './goods';
import type { JobKind } from './types';

const T = (pt: string, en: string): Txt => ({ pt, en });

/** How a job ended, seen from the doorstep. */
export interface Parting {
  kind: JobKind;
  /** What they got, when there is something to say about that in particular. */
  good: Talk | null;
  client: Local | null;
  /** A parcel for the hospital. */
  medicine: boolean;
  /** Where it ended: the id of a landmark or shop, '' for an ordinary address. */
  place: string;
  /** Four stars or more, or a race won. */
  happy: boolean;
  perfect: boolean;
  /** Something never arrived. */
  lost: boolean;
  /** Mean integrity at handover. A four-star order can still be damaged. */
  condition?: number;
  late: boolean;
  /** With plenty of time to spare. */
  early: boolean;
  rain: boolean;
  night: boolean;
  /** The door is on the other ox's side of town. */
  contrary: boolean;
  /** People have heard of the driver. */
  famous: boolean;
  /** The ox already made it to the arena. */
  finished: boolean;
}

type Ending = Record<'bye' | 'sorry', Txt[]>;

/** By kind of job. Items on the menu mostly speak for themselves (goods.ts), so these have to suit all of their kind. Parcels are the exception: no two are alike. */
export const ENDINGS: Record<Exclude<JobKind, 'boi'>, Ending> = {
  gas: {
    bye: [
      T('O feijão já tava me xingando, maninh{o|a}! Entra, que o primeiro prato é teu.', 'The beans were starting to insult me, friend! Come in, the first plate is yours.'),
      T('O gás acabou com o bolo de macaxeira no forno. Tu salvou o bolo, a festa e a paz desta casa.', 'The gas ran out with the cassava cake in the oven. You saved the cake, the party and the peace of this house.'),
      T('Segura só mais um tiquinho. Se esse botijão pega embalo, hoje ele janta na beira do rio.', 'Hang on to it a second. If that canister gets going, it’ll be having supper by the river tonight.'),
      T('Três dias de pão com ovo frio! Hoje tem caldeirada. Passa às oito, que a cabeça do tambaqui é tua.', "Three days of bread and cold eggs! Tonight there's fish stew. Come at eight, the tambaqui's head is yours."),
    ],
    sorry: [
      T('Esse botijão tem mais amassado que a minha vida. Vou deixar ele descansar lá fora. Bem lá fora.', "This canister has more dents than my life story. I'll let it rest outside. Far outside."),
      T('Chegou chiando, mas chegou. Acende tu o fogão, que eu fico olhando ali da esquina.', "It arrived hissing, but it arrived. You light the stove, I'll watch from the corner."),
    ],
  },
  express: {
    bye: [
      T('É pra assinar aqui? Segura a caixa que eu boto até meu nome de batismo.', 'Sign here? Hold the parcel and I’ll even put my middle names down.'),
      T('É presente pra minha mãe. Ela mora aqui na frente, mas com entrega fica mais chique.', "It's a present for my mother. She lives across the street, but delivery makes it fancier."),
      T('Não pergunta o que tem dentro. Se perguntarem lá em casa, era remédio.', "Don't ask what's inside. If anybody at home asks, it was medicine."),
    ],
    sorry: [
      T('Na caixa tava escrito “frágil”. Agora tá escrito “frá” de um lado e “gil” do outro.', 'The box used to say “fragile”. Now it says “fra” on one side and “gile” on the other.'),
      T('Era pro aniversário do meu neto. Pode entregar pra ele mesmo: tá ali, fazendo a barba.', 'It was for my grandson’s birthday. You can give it to him yourself: there he is, shaving.'),
    ],
  },
  feira: {
    bye: [T('Panela no fogo, mesa posta e tu na porta. Hoje até quem brigou vai almoçar junto.', "Pot on the stove, table laid and you at the door. Today even those who aren't speaking will share lunch.")],
    sorry: [T('Da próxima eu vou junto, na carroceria, segurando tudo no colo.', "Next time I'm coming along, in the back, with everything on my lap.")],
  },
  bebida: {
    bye: [
      T('Trinta e seis graus e tu chega com o que beber! Se tu fosse candidat{o|a}, já tava eleit{o|a}.', "Thirty-six degrees and you turn up with drinks! If you were running for mayor, you'd have won by now."),
      T('Deixa na sombra. ...Qual sombra? Aquela ali, do poste. É fina, mas é a que tem.', 'Leave it in the shade. ...What shade? The one from that pole. It is a thin one, but it is all we have.'),
    ],
    sorry: [T('A rua tava com mais sede que eu, né? Bebeu bem, a danada.', 'The road was thirstier than I was, eh? It had a good long drink.')],
  },
  fish: {
    bye: [T('Saiu do rio, subiu no motocar e já vai pra panela. Esse conheceu a cidade toda!', 'Out of the river, onto a motocar and into the pot. This one got to see the whole town!')],
    sorry: [T('Vou caprichar no limão e no cheiro-verde. Pra visita, eu não falo é nada.', "I'll go heavy on the lime and the fresh herbs. As for my guests, I'm not saying a word.")],
  },
  ice: {
    bye: [T('Gelo de verdade! Aqui isso é artigo de luxo, maninh{o|a}. Vou servir em taça.', "Actual ice! Around here that's a luxury, friend. I'll be serving it in a crystal glass.")],
    sorry: [T('Se eu quisesse água morna, abria a torneira.', "If I wanted lukewarm water, I'd open the tap.")],
  },
  lanche: {
    bye: [T('Espia quanta gente apareceu pra me visitar! Engraçado, foi só tu encostar.', 'Look how many people dropped by to see me! Funny, all it took was you pulling up.')],
    sorry: [T('Isso saiu de lá comida e chegou aqui saudade.', 'It left the kitchen as food and got here as a memory.')],
  },
  acai: {
    bye: [T('Roxo na boca, roxo na cuia, roxo no sorriso. Vai com Deus e volta com mais!', 'Purple lips, purple bowl, purple smile. Go with God and come back with more!')],
    sorry: [T('Pelo menos agora eu sei o caminho de volta: é só seguir o roxo.', 'At least now I know the way back: just follow the purple.')],
  },
  pax: {
    bye: [
      T('Cheguei sem chinela, sem voz e sem medo de mais nada. Amanhã no mesmo horário?', 'I arrived with no flip-flops, no voice and no fear of anything ever again. Same time tomorrow?'),
      T('Guarda esse banco pra mim amanhã. Eu venho mesmo que não precise ir a lugar nenhum.', "Save me that seat tomorrow. I'll come even if I have nowhere to go."),
      T('Se perguntarem do meu cabelo, foi o vento. Se insistirem, foi tu.', 'If they ask about my hair, it was the wind. If they insist, it was you.'),
    ],
    sorry: [
      T('Eu pedi uma corrida, não um toró de três rodas! Peraí que as pernas ainda tão vindo.', 'I asked for a ride, not a thunderstorm on three wheels. My legs will be along shortly.'),
      T('Hoje eu nasci de novo umas quatro vezes. Vou ter que fazer festa a semana inteira.', "I was born again about four times today. I'll be throwing birthday parties all week."),
    ],
  },
  race: {
    bye: [
      T('Foi o vento. Foi o sol. Foi esse pneu. ...Tá, foi tu. Mas não espalha.', 'It was the wind. It was the sun. It was this tyre. ...Fine, it was you. Keep it quiet.'),
      T('Quero revanche! Amanhã. Hoje eu tô ocupado: pelo visto, tenho um motocar pra lavar.', "I want a rematch! Tomorrow. Today I'm busy: it seems I have a motocar to wash."),
      T('Parabéns, {contrário|contrária}. Doeu falar isso. Doeu mais que perder.', 'Congratulations, other side. That hurt to say. It hurt more than losing.'),
    ],
    sorry: [
      T('Não fica triste, les{o|a}. Segundo lugar também é lugar. Só não é o meu.', "Cheer up, silly. Second place is a place too. It's just not mine."),
      T('Cheguei tão na frente que tomei um tacacá, paguei e ainda conferi o troco.', 'I got here so far ahead that I had a tacacá, paid for it and counted the change.'),
    ],
  },
  tourist: {
    bye: [
      T('A gente pagou um passeio e ganhou {um|uma} parente. Lá em casa tem rede, viu? Vai visitar!', "We paid for a tour and got a cousin. There's a hammock at our place, you know. Come and visit!"),
      T('Me ensinaram “égua”, “maninho” e “tacacá”. Já posso morar aqui?', 'They taught me “égua”, “maninho” and “tacacá”. Can I move here now?'),
    ],
    sorry: [
      T('O folheto prometia um passeio inesquecível. Não mentiu.', "The brochure promised an unforgettable tour. It didn't lie."),
      T('Das quatrocentas fotos, trezentas e noventa são do meu próprio joelho.', 'Of my four hundred photos, three hundred and ninety are of my own knee.'),
    ],
  },
  move: {
    bye: [
      T('Chegou tudo, até o que eu queria que se perdesse. Que capricho, maninh{o|a}!', 'Everything arrived, even what I was hoping you would lose. What careful work, friend!'),
      T('Casa nova, parede nova, vizinho novo. Só não quero que mude o motocar.', "New house, new walls, new neighbours. The one thing I won't change is the motocar."),
    ],
    sorry: [
      T('Eu saí de uma casa mobiliada e cheguei num quebra-cabeça de mil peças.', 'I left a furnished house and arrived at a thousand-piece puzzle.'),
      T('Vou abrir uma loja de móveis usados. Bem usados. Usados hoje, por ti.', "I'll open a second-hand furniture shop. Very second-hand. As of today, thanks to you."),
    ],
  },
  float: {
    bye: [
      T('Espia ela! Parece que veio andando sozinha. Chama {turma}, que hoje tem choro no Bumbódromo.', "Look at her! As if she had walked here by herself. Call {turma}: there'll be tears at the Bumbódromo tonight."),
      T('Seis meses colando pena, maninh{o|a}. Seis meses! E tu atravessou a cidade com ela no colo.', 'Six months gluing feathers, friend. Six months! And you carried her across town like a baby.'),
    ],
    sorry: [
      T('Calma, Jair, calma... Cola tem, pena tem, noite tem. Só não tem coração pra outra dessa.', "Easy, Jair, easy... There's glue, there are feathers, there's all night. There's no heart left for another one like this."),
      T('Se perguntarem, a alegoria é abstrata.', "If anybody asks, it's an abstract float."),
    ],
  },
};

export const MEDICINE: Ending = {
  bye: [
    T('Remédio na mão, paciente no leito e tu de chinela. {Herói|Heroína} não usa capa mesmo.', "Medicine in hand, patient in bed and you in flip-flops. It's true that heroes don't wear capes."),
    T('A enfermeira mandou um abraço. O doutor mandou tu ir mais devagar. Fica só com o abraço.', 'The nurse sends you a hug. The doctor says to slow down. Just take the hug.'),
  ],
  sorry: [T('A bula manda agitar antes de usar, mas não precisava ser pela ilha inteira.', 'The label does say to shake before use, but not across the whole island.')],
};

/** Passengers on their own two feet again, by where they wanted to go. */
export const ARRIVALS: Record<string, Txt[]> = {
  porto: [T('Chegamos! Meu recreio sai às seis. Se é seis de hoje ou de amanhã, aí já é com Deus.', "We made it! My riverboat leaves at six. Whether it's six today or six tomorrow is in God’s hands.")],
  catedral: [T('Vou acender duas velas: uma pra agradecer a viagem, outra pra pedir juízo pra ti.', "I'll light two candles: one to give thanks for the trip, one to ask for some sense for you.")],
  mercado: [T('É só comprar um jaraqui e voltar. Se eu demorar, encontrei uma comadre. Se demorar muito, duas.', "I'm just buying a jaraqui. If I take long, I ran into a friend. If I take very long, two friends.")],
  hospital: [T('Eu vim só visitar um compadre. Mas, depois daquela curva, vou aproveitar e medir a pressão.', 'I only came to visit a friend. But after that corner, I may as well have my blood pressure taken.')],
  praca_cristo: [T('Domingo tu me acha aqui: pipoca, vento do rio e briga por um banco na sombra.', "You'll find me here on Sunday: popcorn, a breeze off the river and a fight for a bench in the shade.")],
  praca_bois: [T('Nesta praça eu aprendi a dançar, a cantar toada e a fugir da minha mãe. Nessa ordem.', 'In this square I learned to dance, to sing toadas and to run from my mother. In that order.')],
  curral_garantido: [T('Escuta a Batucada! Meu pé já desceu do motocar. O resto vai atrás.', 'Listen to the Batucada! My feet have already left the motocar. The rest of me is following.')],
  curral_caprichoso: [T('Ouviu a Marujada? Meu quadril chegou primeiro que eu.', 'Hear the Marujada? My hips got here before I did.')],
  bumbodromo: [T('Quando eu entro aqui eu esqueço a conta, a dor nas costas e o nome do meu chefe.', 'When I walk in here I forget the bills, my bad back and the name of my boss.')],
  aeroporto: [T('Eu tinha medo de avião. Depois dessa corrida, vou dormir o voo inteiro.', "I used to be scared of flying. After this ride, I'll sleep through the whole flight.")],
  francesa: [T('Agora é rabeta até a outra beira. Depois de ti, banzeiro nenhum me assusta.', "Now it's a canoe to the other shore. After you, no wave on this river can scare me.")],
  campinho: [T('Hoje tem pelada! Se perguntarem, eu sou o reforço que veio de Barreirinha.', "There's a kickabout today! If anybody asks, I'm the new signing from Barreirinha.")],
  cantagalo: [T('Só saio dessa água de dedo todo engilhado. Se ligarem do trabalho, eu tô no médico.', "I'm not leaving that water until my fingers wrinkle. If work calls, I'm at the doctor's.")],
  aninga: [T('Aqui o celular não pega, mas a rede pega a gente. Volto segunda. Ou na outra.', 'Phones catch nothing out here, but hammocks catch you. Back on Monday. Or the one after.')],
  parananema: [T('Tá sentindo? É a horta da minha mãe. Ela já sabe que eu cheguei e já amolou meu terçado.', 'Smell that? My mother’s vegetable garden. She knows I am here, and she has already sharpened my machete.')],
  macurany: [T('Vim ver a castanheira do meu avô. Tem mais de cem anos e nunca andou de motocar. Sorte dela.', 'I came to see my grandfather’s Brazil nut tree. Over a hundred years old, never been on a motocar. Lucky tree.')],
};

/** What a client who was left waiting writes on the Zap. */
export const ZAP = {
  late: [
    T('Deixa, maninh{o|a}. O vizinho já resolveu.', 'Never mind, friend. My neighbour sorted it out.'),
    T('Cancelei. Até o recreio chegou antes de ti!', 'Cancelled. Even the riverboat got here before you!'),
  ],
  lost: [
    T('Soube da carga, viu? A rua inteira já soube.', 'I heard about the load. The whole street has heard.'),
    T('Diz só se tá inteiro. Tu, não a carga.', "Just tell me you're in one piece. You, not the load."),
  ],
  dropped: [
    T('Desistiu de mim, foi? Olha já...', 'Gave up on me, did you? Well, well...'),
    T('Tá bom. Eu espero o próximo motocar.', "Fine. I'll wait for the next motocar."),
  ],
};

const cargo = (p: Parting) => p.kind !== 'pax' && p.kind !== 'tourist' && p.kind !== 'race' && p.kind !== 'float' && !p.medicine;
/** At somebody's own front door, rather than on a square or at the hospital. */
const home = (p: Parting) => cargo(p) && !p.place;

/** What anybody might add, whatever the job, because of how or when it happened. */
export const REMARKS: (Rule<Parting> & { priority?: boolean })[] = [
  { w: 3, when: (p) => p.happy && p.rain && cargo(p), say: [
    T('Choveu tanto que eu já tava esperando uma canoa. Chegou coisa melhor.', 'It rained so hard I was expecting a canoe. Something better turned up.'),
    T('Nesse toró, e tu chega sorrindo! Leva essa toalha. A estampa é feia, mas enxuga.', 'In this downpour, and you turn up smiling! Take this towel. The pattern is ugly, but it dries.'),
  ] },
  { w: 3, when: (p) => p.happy && p.night && cargo(p), say: [
    T('A essa hora, ou é {trabalhador|trabalhadora} ou é curupira. Deixa eu ver teu pé... Pra frente. Boa noite, {trabalhador|trabalhadora}!', "At this hour it's either a hard worker or the Curupira. Show me your feet... Facing forward. Good night, hard worker!"),
    T('Vai pela sombra, maninh{o|a}. É noite, eu sei, mas aqui a gente fala assim mesmo.', "Keep to the shade on your way back, friend. Yes, I know it's night. It's just what we say."),
  ] },
  { w: 2, when: (p) => p.happy && p.early && cargo(p), say: [
    T('Mas já?! Não deu nem tempo de eu reclamar da demora. E eu tinha caprichado na reclamação.', 'Already?! I never got to complain about the wait. And I had prepared such a good complaint.'),
  ] },
  { w: 3, priority: true, when: (p) => p.happy && p.late && !p.lost && p.kind !== 'race', say: [
    T('Demorou um tiquinho, mas quem vive esperando recreio não reclama de motocar.', "It took a while, but people who spend their lives waiting for riverboats don't complain about a motocar."),
    T('Chegou depois da hora, mas chegou. Hoje vamos dar folga pro relógio.', 'A bit late, but you’re here. Let’s give the clock a day off.'),
  ] },
  { w: 2, when: (p) => p.perfect && cargo(p), say: [
    T('Não amassou, não atrasou e não reclamou do calor. Tu é gente ou é {encantado|encantada}?', 'No dents, no delay and not a word about the heat. Are you a person or some kind of spirit?'),
  ] },
  { w: 2, when: (p) => p.happy && p.contrary && home(p), say: [
    T('Tu é do contrário, né? Entrega direitinho, viu? Mas eu nunca disse isso, e tu nunca passou aqui.', "You're from the other side, are you not? You deliver well. But I never said that, and you were never here."),
  ] },
  { w: 2, when: (p) => p.happy && p.famous && !p.contrary && !p.finished && home(p), say: [
    T('Tão dizendo que quem leva o {boi} pra arena este ano é tu. Vou falar que te conheço desde pequen{o|a}.', "They say you're the one taking {boi} into the arena this year. I'll tell everybody I've known you since you were little."),
  ] },
  { w: 3, when: (p) => p.happy && p.finished && !p.contrary && home(p), say: [
    T('Quem levou o {boi} pra arena agora tá na minha porta! Não lavo mais esse portão.', "The one who took {boi} into the arena is standing at my door! I'm never washing this gate again."),
  ] },
  { w: 4, priority: true, when: (p) => p.lost, say: [
    T('Faltou coisa, maninh{o|a}. Se achar na rua, pode ficar: agora ela tem mais história que eu.', 'Something is missing, friend. If you find it on the road, keep it: it has lived more than I have by now.'),
    T('Faltou um pedaço da carga. Conta de novo comigo, que eu já contei duas vezes.', 'Part of the load is missing. Count it with me. I’ve checked twice already.'),
  ] },
  { w: 4, priority: true, when: (p) => !p.happy && p.late && cargo(p), say: [
    T('Quando eu fiz esse pedido, o rio tava cheio. Já secou, já encheu de novo, e tu chegou.', 'When I placed this order the river was high. It has gone down, it has come up again, and here you are.'),
    T('Atrasou tanto que eu já ia mandar buscar o pedido e tu junto.', 'You’re so late I was about to send somebody out for the order. And for you.'),
  ] },
  { w: 4, priority: true, when: (p) => !p.happy && p.late && (p.kind === 'pax' || p.kind === 'tourist'), say: [
    T('Chegamos tarde. Eu devia ter trazido a rede pra tirar um sono no caminho.', 'We’re late. I should have brought my hammock for a nap on the way.'),
  ] },
  { w: 4, priority: true, when: (p) => cargo(p) && p.condition !== undefined && p.condition < 0.82, say: [
    T('Espia o estado da carga. Na próxima curva vai mais devagar, tá?', 'Look at the state of the load. A little slower on that next corner, eh?'),
    T('A carga sentiu a viagem, hein? Na volta, experimenta desviar dos buracos.', 'The load took a beating, eh? Try going round the potholes on the way back.'),
  ] },
];

/** The last word on a job. */
export function lastWords(deck: Deck, p: Parting): Txt {
  // A high rating doesn't entitle a short, late or battered order to a compliment about its punctuality or care.
  const priority = REMARKS.find((r) => r.priority && r.when(p));
  if (priority) return deck.pick(priority.say);
  const mood = p.happy ? 'bye' : 'sorry', own = p.good?.[mood], always = () => true;
  const rules: Rule<Parting>[] = [...REMARKS];
  if (own) rules.push({ w: 6, when: always, say: own });
  if (!own || (p.kind !== 'express' && home(p))) rules.push({ w: own ? 2 : 6, when: always, say: (p.medicine ? MEDICINE : ENDINGS[p.kind as keyof typeof ENDINGS])[mood] });
  if (p.happy && p.kind === 'pax' && ARRIVALS[p.place]) rules.push({ w: 9, when: always, say: ARRIVALS[p.place] });
  // Regulars open their hearts at their own front door, tourists anywhere.
  if (p.happy && p.client && (home(p) || p.kind === 'tourist')) rules.push({ w: p.kind === 'tourist' ? 14 : 4, when: always, say: p.client.bye });
  return deck.draw(rules, p)!;
}
