/** Lines are chosen at the moment of speaking. Save only the reaction, not a language or a voice. */
import type { Txt } from '../core/lang';
import type { JobResult } from '../ui/contracts';
import type { Line, StoryMission } from './data';
import type { JobFacts } from './history';

const T = (pt: string, en: string): Txt => ({ pt, en });

export type Reaction = 'failed' | 'beaten' | 'short' | 'damaged' | 'late' | 'rough' | 'good' | 'trusted' | 'redeemed';

const REPLIES: Record<Reaction, Txt> = {
  failed: T('Da outra vez não deu certo. Bora tentar de novo?', 'It didn’t work out last time. Shall we try again?'),
  beaten: T('Bora tirar a diferença daquela corrida?', 'Ready to make up for that last race?'),
  short: T('Da última vez faltou coisa. Hoje eu vou conferir, viu?', 'Something was missing last time. I’ll be counting today!'),
  damaged: T('Lembra da carga amassada? Pois hoje vai de leve nas curvas.', 'Remember that battered load? Easy on the corners today.'),
  late: T('Da outra vez tu atrasou. Hoje eu trouxe o relógio!', 'You were late last time. Today I brought my watch!'),
  rough: T('Ainda tô lembrando do aperreio da outra vez. Vai com calma!', 'I remember that last job. Take a bit more care this time!'),
  good: T('Olha já quem vem aí! Gostei do teu frete da outra vez.', 'You again! I liked your work last time.'),
  trusted: T('Já te indiquei pra meio mundo! Tu já é de casa.', 'I’m running out of compliments. You’re family now!'),
  redeemed: T('Tu te garantiu no último frete. Já peguei confiança de novo!', 'You proved yourself on that last job. I trust you again!'),
};

type Voice = Record<'bad' | 'good' | 'trusted' | 'redeemed', Txt>;
const VOICES: Record<string, Voice> = {
  avo: {
    bad: T('Quando eu errava o frete, voltava e fazia direito. Bora?', 'When I got a job wrong, I went back and put it right. Ready?'),
    good: T('Conheço essa mão no guidão. Puxou ao avô!', 'I know that grip on the bars. Just like Grandpa!'),
    trusted: T('Já posso atar minha rede. Tu dá conta dos fretes!', 'Time to hang up my hammock. You’ve got the jobs covered!'),
    redeemed: T('Errou, voltou e acertou. Isso é que me dá orgulho.', 'You slipped up, came back and got it right. That makes me proud.'),
  },
  zeca: {
    bad: T('Vamos regular a peça entre o banco e o guidão?', 'Shall we tune the part between the seat and the handlebars?'),
    good: T('Foi chibata aquele frete, hein? Tu já pegou o jeito da máquina!', 'Nice work last time. You’re getting the hang of this machine!'),
    trusted: T('Já te entrego até a chave da oficina!', 'I’d even trust you with the keys to the garage!'),
    redeemed: T('Era só regulagem! O último serviço ficou no ponto.', 'Just needed a tune-up! The last job was spot on.'),
  },
  socorro: {
    bad: T('Da última vez quase queimei o alho de nervoso. Juízo!', 'Nearly burnt the garlic worrying last time. Easy now!'),
    good: T('Gostei do teu frete. Tu vai querer farinha na tua caldeirada?', 'Nice work last time. Want farinha with yours?'),
    trusted: T('Já sei até o tamanho da tua cuia. Hoje é de casa!', 'I even know your bowl size now. This one’s on the house!'),
    redeemed: T('Aquilo já passou. No último frete tu acertou até o sal!', 'All is forgiven. Last time you even got the salt right!'),
  },
  nazare: {
    bad: T('Já me deu um susto. Dois, só se for no ensaio!', 'One scare was enough. Save the next one for rehearsal!'),
    good: T('Gostei de ver da última vez. Bora, que a galera chama!', 'I liked what I saw last time. Come on, the crew’s calling!'),
    trusted: T('De tanto acertar, já ganhou lugar na minha galera!', 'Keep that up and you’ve got a spot in my crew!'),
    redeemed: T('Depois daquele sufoco tu fez bonito. Já voltei a torcer por ti!', 'You did well after that scare. I’m cheering for you again!'),
  },
  rival: {
    bad: T('Da última vez não deu pra ti. Quer revanche?', 'Didn’t go your way last time. Rematch?'),
    good: T('Ainda tô engolindo aquela derrota. Revanche!', 'I’m still swallowing that defeat. Rematch!'),
    trusted: T('De novo, não! Hoje eu que vou na frente!', 'Not again! Today I’m taking the lead!'),
    redeemed: T('Virou o jogo, hein? Bora tirar a prova!', 'Turned it around, did you? Let’s settle this!'),
  },
  pajé: {
    bad: T('Até a pena mais leve sente o baque. Vai com calma.', 'Even the lightest feather feels a jolt. Go gently.'),
    good: T('Da outra vez tu veio no compasso. Vamos de novo?', 'Last time you kept to the beat. Shall we go again?'),
    trusted: T('Tua mão já conhece o peso de cada pena.', 'Your hands know the weight of every feather by now.'),
    redeemed: T('No último frete, tua mão voltou a ser leve como pena.', 'On that last run your touch was feather-light again.'),
  },
  capitao: {
    bad: T('Da outra vez foi muito banzeiro. Hoje eu quero rio liso!', 'Too many waves last time. Today I want smooth water!'),
    good: T('Boa travessia aquela! Vamos largar as amarras?', 'Fine crossing last time! Ready to cast off?'),
    trusted: T('Já posso te entregar o leme do recreio!', 'I’d trust you at the helm of my riverboat now!'),
    redeemed: T('Depois do banzeiro, uma travessia bonita. Assim dá gosto!', 'A fine crossing after those rough waters. That’s the spirit!'),
  },
  'Professor Bosco': {
    bad: T('Trouxe a prova de recuperação. Pode começar!', 'I’ve brought the resit paper. You may begin!'),
    good: T('Boa nota na última prova. Abre o caderno!', 'Good marks last time. Open your notebook!'),
    trusted: T('Boletim assim eu mostro até na reunião dos pais!', 'That’s a report card worth showing at parents’ evening!'),
    redeemed: T('Passou na recuperação. Agora é matéria nova!', 'You passed the resit. Now for the next lesson!'),
  },
  'Mestre Jair': {
    bad: T('Tu me dá trabalho, hein? Hoje eu trouxe cola extra.', 'You keep me busy! I brought extra glue today.'),
    good: T('Belo serviço. Aceita encomenda de alegoria?', 'Fine work. Do you take orders for floats?'),
    trusted: T('Vou fazer teu retrato de isopor lá no galpão!', 'I’ll carve your portrait in foam at the workshop!'),
    redeemed: T('Remendou a fama direitinho. Nem se vê a emenda!', 'You patched up your reputation. Can’t even see the seam!'),
  },
  'Seu Pororoca': {
    bad: T('VOU PEDIR COM CALMA! Faz melhor que da outra vez, tá?', 'I’LL ASK QUIETLY! A little better than last time, please?'),
    good: T('GOSTEI DO SERVIÇO! Desculpa, tô falando baixo.', 'I LIKED YOUR WORK! Sorry, this is my indoor voice.'),
    trusted: T('JÁ CONHEÇO ESSA BUZINA! Quer ver eu imitar?', 'I KNOW THAT HORN BY NOW! Want to hear my impression?'),
    redeemed: T('AGORA SIM! Depois do último serviço até baixei o tom.', 'THAT’S BETTER! After the last job I even toned it down.'),
  },
  'Dona Marlene': {
    bad: T('Lá na rua ainda falam daquela tua leseira. Capricha!', 'My street still talks about that blunder of yours. Make this one count!'),
    good: T('Contei na janela como tu trabalha bem. Já te ligaram?', 'Told the street what a good job you did. Has anyone called?'),
    trusted: T('Já virei tua propaganda de janela em janela!', 'I’m your very own advertising service, window to window!'),
    redeemed: T('Tu acertou a mão no último serviço. Já corrigi a fofoca!', 'You got it right last time. I’ve corrected the gossip!'),
  },
  Klaus: {
    bad: T('Da outra vez foi muita aventura. Hoje só passeio, bitte!', 'Last time was quite an adventure. Just a tour today, bitte!'),
    good: T('Gostei tanto que voltei. Hoje quero a janela!', 'I liked it so much I came back. Window seat today!'),
    trusted: T('Mais um passeio e eu já viro guia. Wunderbar!', 'One more tour and I can be the guide. Wunderbar!'),
    redeemed: T('O último passeio me fez esquecer o susto. Wunderbar!', 'The last tour made me forget the scare. Wunderbar!'),
  },
};

export function greeting(key: string, reaction: Reaction): Txt {
  const voice = VOICES[key];
  if (!voice) return REPLIES[reaction];
  return voice[reaction === 'good' || reaction === 'trusted' || reaction === 'redeemed' ? reaction : 'bad'];
}

/** The move has four pieces. A mean tells us about the load, never which piece was scratched or missing. */
function move(f: JobFacts): Txt {
  if (f.delivered < 4) return T(
    'Tá faltando coisa! Primeiro vou conferir se a geladeira de 1987 tá aqui. Depois conto o resto.',
    'Something’s missing! First I’ll check for my 1987 fridge. Then I’ll count the rest.');
  if (f.condition < 0.65 && !f.late) return T(
    'Égua, olha como vieram as coisas! Minha geladeira aguentou desde 1987. Espero que ainda ligue.',
    'Look at the state of my things! That fridge has held up since 1987. I hope it still runs.');
  if (f.condition < 1) return f.late > 0
    ? T('Além de demorar, tu me traz as coisas assim? A geladeira é de 1987, mas eu sei de cor cada risco dela.',
      'Late and battered! That fridge is from 1987, but I remember every scratch on my things.')
    : T('Olha o estado dessa mudança! Vou conferir até a borracha da minha geladeira de 1987.',
      'Look at the state of my things! I’ll be checking every inch of my 1987 fridge, right down to the seal.');
  if (f.late > 0) return T(
    'Demorou, hein? A geladeira é de 1987. Do jeito que tu vinha, ia chegar no centenário dela!',
    'You’re late! That fridge is from 1987. At that pace you nearly made it in time for her hundredth birthday!');
  return T('Nem um arranhão na minha geladeira de 1987! Agora ela vai roncar na casa da minha irmã.',
    'Not a scratch on my 1987 fridge! Now she can do her snoring at my sister’s place.');
}

/** Keep the handover of the keys, the arena entrance, rewards and the final family scene intact. */
export function storyOutro(mission: StoryMission, result: JobResult, facts: JobFacts): Line[] {
  if (!result.ok || (mission.kind === 'race' && facts.place !== 1)) return [];
  const { id, outro } = mission;
  const late = facts.late > 0;
  const rough = facts.crashed > 0 || result.stars < 4;
  const damaged = facts.condition < 0.82;
  const replace = (text: Txt): Line[] => [{ who: outro[0].who, text }, ...outro.slice(1)];
  const before = (who: Line['who'], text: Txt): Line[] => [{ who, text }, ...outro];
  if (id === 's6') return replace(move(facts));
  switch (id) {
    case 'pedal1':
      if (late || damaged) return replace(late
        ? T('Um frete! As bandeirinhas demoraram, mas já podem subir. Faltam dois!', 'One down! The bunting took its time, but it can go up now. Two to go!')
        : T('Um frete! Vamos alisar as bandeirinhas antes de pendurar. Faltam dois!', 'One down! Let’s smooth out that bunting before it goes up. Two to go!'));
      break;
    case 'pedal2':
      if (late || damaged) return before('socorro', late
        ? T('As frutas atrasaram. Corre que ainda tem gente esperando café!', 'The fruit is late. Hurry, somebody’s still waiting for breakfast!')
        : T('Olha a goiaba! Teu avô avisou, né? Hoje tem suco.', 'Look at those guavas! Grandpa warned you, didn’t he? Juice it is.'));
      break;
    case 'pedal3':
      if (late || damaged) return before('zeca', late
        ? T('O café atrasou tanto que eu quase botei teu avô pra roer a chave!', 'Breakfast is so late I nearly let Grandpa chew on the keys!')
        : T('Olha o sanduíche! Eu pedi na chapa, não na prensa da oficina!', 'Look at that sandwich! I asked for a griddle, not the workshop press!'));
      break;
    case 's1':
      if (late) return replace(T('Atrasou, hein? Separa tua parte pra oficina. Vamos acertar esse motor.', 'Late, eh? Save your cut for the garage. Let’s tune that engine.'));
      if (facts.condition < 1 || result.stars < 5) return replace(T(
        'Botijão não é bola, viu? Guarda tua parte pra melhorar a suspensão na oficina.',
        'Canisters aren’t footballs! Put your cut towards better suspension at the shop.'));
      break;
    case 's2':
      if (late) return replace(T('O peixe atrasou, o freguês não! Me ajuda a pôr a mesa pra caldeirada.', 'The fish is late, the customers aren’t! Help me set the table for the stew.'));
      if (damaged) return replace(T('Espia esse pirarucu! Quem trata o peixe aqui sou eu, viu?', 'Look at that pirarucu! I’m the one who cleans the fish around here!'));
      if (result.stars < 5) return replace(T('Peixe não gosta de passeio! Na próxima, direto pra cá!', 'Fish don’t care for sightseeing. Straight here next time!'));
      break;
    case 's3':
      if (late) return replace(T('Atrasou! Escuta {banda}. Vou ter que dançar duas toadas de uma vez!', 'We’re late! Hear {banda}? I’ll have to dance to two songs at once!'));
      if (rough) return replace(T('Devagar! Quem tem que sacudir a galera é {banda}, não tu!', 'Easy! It’s up to {banda} to shake up the crowd, not you!'));
      break;
    case 's4':
      if (rough || facts.rain) return replace(T('Tu ganhou. Passa o balde que eu lavo. Mas na arena quem ganha é o meu boi!', 'You won. Hand me the bucket, I’ll wash it. But in the arena my ox wins!'));
      break;
    case 's5':
      if (late || rough) return replace(late
        ? T('Atrasou o passeio! Ainda bem que quem apita a saída do barco sou eu.', 'The tour ran late! Lucky I’m the one who sounds the departure whistle.')
        : T('Vão contar em Manaus que o banzeiro maior foi em terra firme!', 'They’ll tell Manaus the biggest waves were on dry land!'));
      break;
    case 's7':
      if (late || damaged) return replace(late
        ? T('A onça se atrasou, mas já se ouve o rugido. Agora falta o {boi}.', 'The jaguar is late, but hear her roar. Only {boi} is missing now.')
        : T('Traz a cola e as penas. A onça ainda vai rugir. Agora falta o {boi}.', 'Bring glue and feathers. The jaguar will roar yet. Now we need {boi}.'));
      break;
    case 's8':
      if (late || damaged) return [outro[0], { who: 'zeca', text: late
        ? T('A espera foi comprida. Teu avô esperou a vida toda por essa entrada!', 'That was quite a wait. Your grandpa waited his whole life for this entrance!')
        : T('Tem marca da viagem, mas tá na arena. Era o sonho do teu avô!', 'He bears the marks of the journey, but he’s in the arena. Your grandpa’s dream!') }, ...outro.slice(1)];
      break;
    case 's9':
      if (late || damaged) return before('pajé', late
        ? T('A arara demorou a voltar pro ninho. Ainda dá tempo de fazer arte!', 'The macaw is late back to her nest. Still time for some craftwork!')
        : T('Guarda as penas soltas. Até o que quebrou vai ganhar vida nova.', 'Save the loose feathers. Even the broken pieces get a new life.'));
      break;
    case 's10':
      if (late || damaged) return before('socorro', late
        ? T('Atrasou! Até as abelhas já devem estar perguntando pelo mel.', 'Late! Even the bees must be asking after that honey by now.')
        : T('Devagar com essas caixas! Deixa eu conferir os vidros.', 'Easy with those battered boxes! Let me check the jars.'));
      break;
    case 's11':
      if (late || damaged) return replace(late
        ? T('Atrasou, mas trouxe a fila. Ainda bem que hoje não valia corrida!', 'Late, but you brought the convoy. Good thing today wasn’t a race!')
        : T('A caixa de som sentiu o caminho. Quer que eu puxe o canto?', 'That speaker had a rough ride. Want me to lead the singing?'));
      break;
    case 's12':
      if (late || damaged) return replace(late
        ? T('Demorou! Na fila da água, vermelho e azul já viraram compadres.', 'Took you long enough! Reds and blues made friends waiting for water.')
        : T('Olha esses garrafões! Traz os copos, que a sede não escolhe cor.', 'Look at those jugs! Bring the cups. Thirst doesn’t pick sides.'));
      break;
    case 's13':
      if (late || rough) return before('avo', late
        ? T('Chegamos tarde, Nazaré! Em que pedra será que já vai o bingo?', 'We’re late, Nazaré! What number do you think they’re on?')
        : T('Segura a cartela, Nazaré, que eu tô segurando a dentadura!', 'Hold my card, Nazaré! I’m holding on to my teeth!'));
      break;
  }
  return outro;
}
