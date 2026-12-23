/** Everything people shout, mumble and complain about. Written in the way Parintins talks. */
import type { Team } from '../core/contracts';
import type { Txt } from '../core/lang';

const T = (pt: string, en: string): Txt => ({ pt, en });

export const CLIENTS = [
  'Dona Neuza', 'Seu Raimundo', 'Tia Cleide', 'Dona Marlene', 'Seu Ademir', 'Dona Graça', 'Seu Manduca', 'Curica', 'Professor Bosco', 'Dona Zuleide',
  'Seu Pororoca', 'Mestre Jair', 'Dona Iracema', 'Seu Valdir', 'Cabeça', 'Dona Conceição', 'Seu Tucuxi', 'Maninha', 'Dona Rosilda', 'Seu Bené',
];

export const TOURISTS = ['Klaus', 'Priscila de Curitiba', 'Mr. Thompson', 'Yuki', 'Casal de Goiânia', 'Marie', 'Seu Osvaldo de SP', 'Ingrid'];

export const PAX = {
  board: [
    T('Bora, mano! Já tô atrasado!', "Let's go, man! I'm already late!"),
    T('Pisa fundo que a toada já começou!', 'Floor it, the toada already started!'),
    T('Vai com emoção ou sem emoção? COM!', 'With thrills or without? WITH!'),
    T('Segura firme, galera!', 'Hold tight, everybody!'),
    T('Tem troco pra cem?', 'Got change for a hundred?'),
  ],
  thrill: [
    T('ÉGUA! Faz de novo!', 'WHOA! Do it again!'),
    T('Isso é motocar ou foguete?!', 'Is this a motocar or a rocket?!'),
    T('Chibata, mano!', 'Awesome, man!'),
    T('Mamãe do céu, que curva linda!', 'Mother of heaven, what a corner!'),
    T('Meu chapéu! ...deixa, vai embora!', 'My hat! ...forget it, keep going!'),
  ],
  crash: [
    T('Tu é leso, é?!', 'Are you nuts?!'),
    T('Olha a parede, criatura!', 'Watch the wall, you creature!'),
    T('Isso vai sair da gorjeta!', "That's coming out of your tip!"),
    T('Eu tenho filho pra criar!', 'I have kids to raise!'),
  ],
  slow: [
    T('De bicicleta eu já tinha chegado...', "I'd be there by now on a bike..."),
    T('Tá passeando, é?', 'Are we sightseeing?'),
    T('O tempo tá correndo, mano!', "Clock's ticking, man!"),
  ],
  happy: [
    T('Melhor corrida da ilha!', 'Best ride on the island!'),
    T('Pode ficar com o troco!', 'Keep the change!'),
    T('Vou contar pra todo mundo de ti!', "I'll tell everyone about you!"),
  ],
  sad: [
    T('Na próxima eu vou a pé.', "Next time I'll walk."),
    T('Preciso de um chá de camomila...', 'I need some chamomile tea...'),
  ],
  tourist: [
    T('Olha! Um boto! ...não, é uma sacola.', "Look! A dolphin! ...no, it's a bag."),
    T('É verdade que aqui a cidade é metade vermelha, metade azul?', "Is it true the town is half red, half blue?"),
    T('Que calor é esse, meu Deus?', 'Good lord, is it always this hot?'),
    T('Para, para! Preciso de foto!', 'Stop, stop! I need a photo!'),
    T('O que é tacacá? Parece sopa elétrica.', 'What is tacacá? It tastes like electric soup.'),
  ],
  rivalSide: [
    T('Passa rápido que aqui é território do contrário!', "Hurry, this is the other side's turf!"),
  ],
};

export const DELIVERY = {
  gas: {
    good: [T('Bem na hora do feijão! Deus te pague.', 'Just in time for the beans! God bless you.'), T('Nem amassou! Café?', 'Not even a dent! Coffee?')],
    bad: [T('Esse botijão veio rolando, foi?', 'Did this canister roll here by itself?')],
  },
  express: {
    good: [T('Já?! Eu nem desliguei o telefone!', "Already?! I hadn't even hung up!"), T('Tu voa, é?', 'Do you fly or what?')],
    bad: [T('Encomendei pra ontem...', 'I needed this yesterday...')],
  },
  feira: {
    good: [T('Chegou o almoço! Entra, tem café.', 'Lunch is here! Come in, there is coffee.')],
    bad: [T('A feira veio andando, foi?', 'Did the groceries walk here?')],
  },
  fish: {
    good: [T('Tá pulando ainda! Fresquinho!', "It's still jumping! So fresh!"), T('Esse vai direto pra brasa.', 'This goes straight on the coals.')],
    bad: [T('Esse peixe já se aposentou.', 'This fish has already retired.')],
  },
  ice: {
    good: [T('Gelo de verdade! Salvou a cerveja.', 'Actual ice! You saved the beer.')],
    bad: [T('Pedi gelo e veio um balde de água.', 'I ordered ice and got a bucket of water.')],
  },
  lanche: {
    good: [T('Cheirou longe! Senta e come também.', 'I smelled it a mile off! Sit and have some.')],
    bad: [T('Isso já foi comida um dia.', 'This was food once.')],
  },
  acai: {
    good: [T('Grosso, roxo e cheio! Do jeito certo.', 'Thick, purple and full! Just right.')],
    bad: [T('Tem mais açaí na rua que no paneiro!', "There's more açaí on the road than in the basket!")],
  },
  move: {
    good: [T('Até a geladeira gostou da viagem!', 'Even the fridge enjoyed the ride!')],
    bad: [T('Cadê a perna do meu sofá?', "Where is my sofa's leg?")],
  },
  float: {
    good: [T('Inteirinha! A arena vai tremer!', 'Not a feather missing! The arena will shake!')],
    bad: [T('Vamos precisar de muita cola...', "We're going to need a lot of glue...")],
  },
};

export const NEWS = {
  great: [
    T('MOTOCAR VOA BAIXO E CIDADE APLAUDE', 'MOTOCAR FLIES LOW, TOWN APPLAUDS'),
    T('PREFEITO QUER SELFIE COM MOTOCARREIRO', 'MAYOR WANTS SELFIE WITH MOTOCAR DRIVER'),
    T('ENTREGA TÃO RÁPIDA QUE CHEGOU ANTES DO PEDIDO', 'DELIVERY SO FAST IT BEAT THE ORDER'),
  ],
  ok: [
    T('DIA CALMO: SÓ TRÊS GALINHAS ASSUSTADAS', 'CALM DAY: ONLY THREE CHICKENS STARTLED'),
    T('TUCUPI SOBE, MOTOCAR DESCE A RAMPA', 'TUCUPI PRICES UP, MOTOCAR DOWN THE RAMP'),
    T('BOTO É VISTO NO PORTO USANDO CHAPÉU', 'DOLPHIN SPOTTED AT PORT WEARING A HAT'),
    T('BODÓ FOGE DA BACIA E PEDE CARONA', 'BODÓ ESCAPES BASIN, HITCHES A RIDE'),
    T('FLAU, FLAL OU DIN-DIN? DEBATE DERRETE NA PRAÇA', 'FLAU, FLAL OR DIN-DIN? DEBATE MELTS IN THE SQUARE'),
    T('VIZINHO TOCA “PERRECHEIRO” 40 VEZES; RUA JÁ SABE ATÉ A RESPIRAÇÃO', 'NEIGHBOUR PLAYS “PERRECHEIRO” 40 TIMES; STREET NOW KNOWS EVERY BREATH'),
    T('CURUPIRA OUVE “TRILHA DO CURUPIRA” E SAI DANÇANDO PRA TRÁS', 'CURUPIRA HEARS “TRILHA DO CURUPIRA”, DANCES OFF BACKWARDS'),
  ],
  bad: [
    T('MORADOR ENCONTRA BOTIJÃO DENTRO DA PISCINA', 'LOCAL FINDS GAS CANISTER IN HIS POOL'),
    T('RUA AMANHECE COBERTA DE TUCUPI; VIZINHOS TRAZEM CUIA', 'STREET WAKES UP COVERED IN TUCUPI; NEIGHBOURS BRING BOWLS'),
    T('MURO DA RUA CORDOVIL PEDE INDENIZAÇÃO', 'WALL ON CORDOVIL STREET DEMANDS COMPENSATION'),
    T('CACHORRO CARAMELO DIRIGE MELHOR, DIZ PESQUISA', 'CARAMEL DOG DRIVES BETTER, STUDY FINDS'),
  ],
};

export const STUNTS = {
  drift: T('DE LADO!', 'SIDEWAYS!'),
  bigDrift: T('CURVA CHIBATA!', 'EPIC DRIFT!'),
  air: T('VOOU!', 'AIRBORNE!'),
  bigAir: T('TIPO URUBU!', 'LIKE A VULTURE!'),
  near: T('RASPOU!', 'CLOSE ONE!'),
  tilt: T('DUAS RODAS!', 'TWO WHEELS!'),
  speed: T('PÓ-PÓ-PÓ NO TALO!', 'FULL THROTTLE!'),
  smash: T('OLHA A BAGUNÇA!', 'WHAT A MESS!'),
  catch: T('SEGUREI!', 'GOT IT!'),
  clean: T('PERFEITO!', 'PERFECT!'),
};

export const CROWD_HONK = [T('Fala, motocar!', 'Hey, motocar!'), T('Buzina mais!', 'Honk more!'), T('Ê, meu boi!', "That's my ox!")];

/** What each side sings back: toadas of the 2026 Festival, by title. Titles stay in Portuguese, they are names. */
export const CHANTS: Record<Team, Txt[]> = {
  garantido: [
    T('Gara-gara-gara-Garantido, amor!', 'Gara-gara-gara-Garantido, amor!'),
    T('Vermelho a vida toda!', 'Vermelho a vida toda! Red for life!'),
    T('Ninguém segura nosso amor!', 'Ninguém segura nosso amor! Nobody can hold it back!'),
    T('Arreda, que chegou a Garantidada!', 'Step aside, the Garantidada is here!'),
  ],
  caprichoso: [
    T('Esse é o brinquedo que canta seu chão!', 'Brinquedo que canta seu chão! The ox that sings its land!'),
    T('Eu escolhi ser Caprichoso!', 'Eu escolhi ser Caprichoso! I chose blue!'),
    T('É hoje! Lá vem o boi!', 'É hoje! Tonight is the night!'),
    T('Escuta o surdão do Bacuri!', 'Hear that? O surdão do Bacuri!'),
  ],
};

export const RIVAL_LINES = {
  ahead: [T('Come poeira, meu consagrado!', 'Eat my dust, champ!'), T('Tá de freio de mão puxado, é?', 'Is your handbrake on?'), T('Te espero na linha de chegada!', "I'll wait for you at the finish line!")],
  behind: [T('Ei! Isso aí é turbo de quê?!', 'Hey! What kind of turbo is that?!'), T('Aproveita, que na reta eu te pego!', "Enjoy it, I'll get you on the straight!"), T('Meu motor tá frio, só isso!', "My engine's cold, that's all!")],
};

/** Radio Alvorada bulletins: hour of day and text. */
export const RADIO: { hour: number; text: Txt }[] = [
  { hour: 7.2, text: T('Bom dia, ilha! 29 graus e subindo. Quem tem pressa que beba guaraná!', 'Good morning, island! 29 degrees and rising. In a hurry? Drink guaraná!') },
  { hour: 8.4, text: T('Abrindo a manhã com “Brinquedo Que Canta Seu Chão”. Metade da ilha aumenta o volume, metade finge que o rádio quebrou.', 'Opening the morning with “Brinquedo Que Canta Seu Chão”. Half the island turns it up, half pretends the radio is broken.') },
  { hour: 9.6, text: T('Recreio atracando no porto. Cuidado com turista atravessando de olho no celular.', 'Riverboat docking at the port. Watch out for tourists crossing while filming.') },
  { hour: 10.8, text: T('Pedido da Baixa do São José: “Perrecheiro”. Pedido da Francesa: qualquer uma, menos “Perrecheiro”.', 'Request from Baixa do São José: “Perrecheiro”. Request from Francesa: anything but “Perrecheiro”.') },
  { hour: 12, text: T('Meio-dia! 36 graus na sombra, e a sombra tá ocupada.', 'Noon! 36 degrees in the shade, and the shade is taken.') },
  { hour: 14.3, text: T('Achado e perdido: um botijão azul descendo a ladeira sozinho.', 'Lost and found: one blue canister rolling downhill on its own.') },
  { hour: 15.4, text: T('No ar, “Parintins: Portal do Encantamento”. Dizem que o portal fica no porto, logo depois da fila.', 'On air, “Parintins: Portal do Encantamento”. They say the portal is at the port, right after the queue.') },
  { hour: 16.6, text: T('Caiu a temperatura: 33! Já dá pra pegar um casaco.', 'Temperature dropped to 33! Time for a sweater.') },
  { hour: 18.1, text: T('Pôr do sol na orla. Se tu não parou pra ver, tu não é daqui.', "Sunset on the riverfront. If you didn't stop to look, you're not from here.") },
  { hour: 19, text: T('Dona Creuza oferece “Eu Escolhi Ser Caprichoso” ao marido, que escolheu ser Garantido.', 'Dona Creuza dedicates “Eu Escolhi Ser Caprichoso” to her husband, who chose to be Garantido.') },
  { hour: 20, text: T('Tem ensaio na Cidade Garantido e no Curral Zeca Xibelão. A ilha não dorme, só cochila.', "Rehearsals tonight at Cidade Garantido and Curral Zeca Xibelão. The island doesn't sleep, it naps.") },
  { hour: 22, text: T('Última chamada pro tacacá. Quem tomou, treme. Quem não tomou, treme de vontade.', 'Last call for tacacá. If you had some, you tingle. If not, you tremble for it.') },
];

/** Mid-ride dares: finish one before the timer runs out for a cash tip. */
export const REQUESTS = {
  drift: T('Faz um drift bonito aí!', 'Do a pretty drift!'),
  boost: T('Solta o turbo, mano!', 'Hit the turbo, man!'),
  horn: T('Buzina pro povo!', 'Honk for the people!'),
  near: T('Tira um fino daquela moto!', 'Shave past that motorbike!'),
  fast: T('Quero ver passar de {n} por hora!', 'Let me see you pass {n} km/h!'),
  smash: T('Derruba umas cadeiras, ninguém gosta delas!', 'Knock over some chairs, nobody likes them!'),
};
