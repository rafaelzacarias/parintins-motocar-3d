/**
 * The regulars: everybody who orders something or books a tour. A name always comes with the same face, at the door and in
 * the dialogue panel, and with its own way of saying goodbye. `seed` was picked by eye: /dev/ui.html?screen=cast shows them all.
 *
 * The driver is a kid ("curumim" or "cunhantã"): people feed, bless and tease them, nothing else.
 */
import type { PersonKind, PersonLook, Team } from '../core/contracts';
import type { Txt } from '../core/lang';

const T = (pt: string, en: string): Txt => ({ pt, en });

export interface Local {
  name: string;
  look: PersonLook;
  /** Last words when all went well, whatever it was that got delivered. */
  bye: Txt[];
}

const who = (name: string, kind: PersonKind, seed: number, ...bye: Txt[]): Local => ({ name, look: { seed, kind }, bye });

export const CLIENTS: Local[] = [
  who('Dona Neuza', 'elder', 22, T('Deus te abençoe, {meu filho|minha filha}. Se a vizinha perguntar quanto custou, foi o dobro.', 'God bless you, dear. If my neighbour asks what it cost, it was double.')),
  who('Seu Raimundo', 'elder', 78, T('Teu avô entregava aqui em casa. Também dizia “já tô chegando” e também chegava. Às vezes.', 'Your grandpa used to deliver here. He also used to say “almost there”, and he also used to arrive. Sometimes.')),
  who('Tia Cleide', 'woman', 97, T('Hoje já chegou a chuva, a visita e a conta de luz. Tu foi {o único|a única} que eu gostei de ver.', "So far today I got rain, visitors and the power bill. You're the only one I was glad to see.")),
  who('Dona Marlene', 'woman', 439, T('A rua toda tá na janela. Buzina na saída, que aí eu tenho assunto até amanhã.', "The whole street is at the window. Honk on your way out and I'll have gossip until tomorrow.")),
  who('Seu Ademir', 'man', 427, T('Entrega no ângulo, sem chance pro goleiro! Se o meu time jogasse como tu dirige, saía da lanterna.', "Top corner, no chance for the keeper! If my team played the way you drive, we wouldn't be bottom of the table.")),
  who('Dona Graça', 'elder', 1211, T('Acendi uma vela pra Nossa Senhora do Carmo quando tu saiu. Não queimou nem a metade!', "I lit a candle to Our Lady of Carmo when you set off. It hasn't even burned halfway!")),
  who('Seu Manduca', 'elder', 45, T('Ligeir{o|a}, hein? Ontem peguei um pirarucu assim: três metros, de óculos e falando inglês.', 'Quick, eh? Yesterday I caught a pirarucu like that: ten feet long, in glasses, speaking English.')),
  who('Curica', 'man', 800, T('Me chamam de Curica porque qualquer vento me leva. Hoje quem trouxe o vento foi tu!', 'They call me Curica, like the paper kite: any breeze carries me off. Today the breeze was you!')),
  who('Professor Bosco', 'elder', 19, T('Nota dez. Menos um décimo pela buzina na hora da leitura. Nove e nove: passou direto.', 'Ten out of ten. Minus a tenth for honking during reading time. Nine point nine: you pass.')),
  who('Dona Zuleide', 'woman', 620, T('Pontual e educad{o|a}. Vou te recomendar pra todo mundo, menos pra minha cunhada, que só compra fiado.', "Punctual and polite. I'll recommend you to everyone but my sister-in-law, who never pays.")),
  who('Seu Pororoca', 'man', 237, T('CHEGOU! Desculpa o grito, maninh{o|a}, isso sou eu cochichando. Quando eu grito, o rio sobe.', 'IT IS HERE! Sorry, friend, that was me whispering. When I shout, the river rises.')),
  who('Mestre Jair', 'worker', 13, T('Ano que vem tu sai numa alegoria: dez metros de altura, mexendo a cabeça e piscando o olho.', "Next year you're going on a float: ten metres tall, nodding your head and winking.")),
  who('Dona Iracema', 'woman', 56, T('Eu disse pro meu marido que tu não demorava. Ele apostou a louça da semana. Obrigada, viu?', "I told my husband you wouldn't be long. He bet a week of dishes on it. Thank you, dear.")),
  who('Seu Valdir', 'man', 105, T('Tá, chegou direito. Eu ia pedir desconto, mas a patroa tá olhando. Vai, antes que eu crie coragem.', 'Fine, it arrived in one piece. I was going to ask for a discount, but my wife is watching. Go, before I find the courage.')),
  who('Cabeça', 'man', 2036, T('Me chamam de Cabeça, mas quem teve a ideia de te chamar foi a minha mãe. Eu só gritei da janela.', 'They call me Brains, but calling you was my mum’s idea. I only shouted from the window.')),
  who('Dona Conceição', 'elder', 65, T('Só saio do portão quando tu dobrar a esquina. Gosto de ver se vai com Deus ou se vai com pressa.', 'I stay at the gate until you turn the corner. I like to see whether you go with God or in a hurry.')),
  // The boto comes ashore as a man in white who never takes his hat off: it hides the blowhole.
  who('Seu Tucuxi', 'man', 3872,
    T('Agradecido, {moço|moça}. Não, o chapéu eu não tiro, não. Costume. ...Tem festa na beira do rio hoje?', 'Much obliged. No, no, the hat stays on. Habit. ...Any parties by the river tonight?'),
    T('Se um dia tu cair n’água, chama meu nome. Eu moro perto. Bem perto. Quase dentro.', 'If you ever fall in the river, call my name. I live close by. Very close. Practically in it.')),
  who('Maninha', 'woman', 114, T('{Maninho|Maninha} do céu! Já te dei cinco estrelas. Dava seis, mas o Zap do Frete não deixa.', "Oh my days! Five stars, done. I'd give six, but the app won't let me.")),
  who('Dona Rosilda', 'vendor', 58, T('Já almoçou? Mentira, tá na tua cara. Leva essa marmita e me devolve o pote, que o pote é da família.', "Had lunch? Liar, it's written on your face. Take this lunchbox and bring back the tub: that tub is family.")),
  who('Seu Bené', 'elder', 66, T('Cinquenta anos de rabeta e nunca cheguei tão ligeiro em canto nenhum. Também, o rio faz cada curva...', 'Fifty years at the tiller of a canoe and I never got anywhere this fast. Then again, that river does love a bend...')),
];

export const TOURISTS: Local[] = [
  who('Klaus', 'tourist', 13, T('Wunderbar! Na Alemanha, isso que a gente fez hoje pede três carteiras e um capacete. Por curva.', 'Wunderbar! In Germany, what we did today takes three licences and a helmet. Per corner.')),
  who('Priscila de Curitiba', 'tourist', 113, T('Eu trouxe três casacos. Três! Alguém quer? Troco tudo por um flau.', "I packed three coats. Three! Anybody want them? I'll trade the lot for an ice pop.")),
  who('Mr. Thompson', 'tourist', 7, T('Very good! Tirei quatrocentas fotos. Teu retrovisor saiu em todas, mas é um belo retrovisor.', "Very good! I took four hundred photos. Your mirror is in every one of them, but it's a fine mirror.")),
  // Japanese families settled across the river in the 1930s and taught the Amazon to grow jute.
  who('Yuki', 'tourist', 2043, T('Meu bisavô plantou juta aqui perto, na Vila Amazônia. Hoje eu entendi por que ele nunca quis voltar.', 'My great-grandfather grew jute near here, in Vila Amazônia. Today I understood why he never went back.')),
  who('Casal de Goiânia', 'tourist', 23, T('Em Goiás boi é o que não falta, mas nenhum dança desse jeito. Vamos ter uma conversa séria com o rebanho.', "Goiás is full of oxen, but not one of them dances like that. We'll be having a serious talk with the herd.")),
  who('Marie', 'tourist', 437, T('O tacacá levou a minha língua, o calor levou o meu batom e tu levou o meu medo. Que ilha!', 'The tacacá took my tongue, the heat took my lipstick and you took my fear. What an island!')),
  who('Seu Osvaldo de SP', 'tourist', 46, T('Meu, em São Paulo a gente ainda tava saindo do estacionamento. Aqui já deu a volta na ilha!', "Man, back in São Paulo we'd still be leaving the car park. Here we've been all around the island!")),
  who('Ingrid', 'tourist', 289, T('Na minha terra o verão cai numa terça-feira. Aqui ele mora. Posso morar também?', 'Where I come from, summer falls on a Tuesday. Here it is a resident. Can I be one too?')),
];

/** People of the story as they stand in the street. Their portraits are drawn by hand (ui/portraits.ts). */
export const STARS: Record<'socorro' | 'nazare' | 'uira', PersonLook> = {
  socorro: { seed: 62, kind: 'vendor' }, nazare: { seed: 85, kind: 'elder' }, uira: { seed: 16, kind: 'fan' },
};

const TINTS = ['#ffb52e', '#35c3d6', '#ff8a5c', '#7be07b', '#8fc7ff', '#c79bf0', '#ff8fc0', '#ffd23c'];
export const teamTint = (team: Team) => team === 'garantido' ? '#ff7a6b' : '#7db4ff';
/** Colour of somebody's name tag: their ox's when they wear it, otherwise always the same one. */
export const tint = (l: PersonLook) => (l.team && l.kind === 'fan' ? teamTint(l.team) : TINTS[l.seed % TINTS.length]);
