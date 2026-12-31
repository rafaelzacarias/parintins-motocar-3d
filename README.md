# Motocar Parintins

**Jogar agora / Play now:** [motocar.bumbarush.com](https://motocar.bumbarush.com/)

Um jogo de direção 3D arcade na ilha que se divide em duas todo mês de junho. Teu avô te dá um triciclo: faz três fretes no pedal pra ganhar a chave do motocar. Depois, entrega gás de cozinha, leva a galera pro Bumbódromo, monta a tua máquina e vira o motocarreiro que carrega o Boi pra arena na noite do Festival.

*A 3D arcade driving game set in a stylised Parintins, the Amazon island that splits into red and blue every June. Complete three jobs on Grandpa's pedal tricycle to earn the keys to his motocar. Deliver propane, drive fans to the Bumbódromo, upgrade your machine and become the driver who carries the Ox into the arena on Festival night. Fully playable in English and Portuguese.*

![Desfile do Festival à noite, passageiros a caminho do Bumbódromo, drift na pista do aeroporto, tela inicial, arquibancada vermelha e trapiche da Francesa](docs/telas.jpg)

## Vídeos / Videos

Tudo gravado no próprio jogo. *All recorded in the game itself.*

### ❤️ Garantido

<table>
<tr>
<td width="50%" valign="top">

**Um resumo em 26 segundos:** do triciclo ao Bumbódromo. *The short version: from the tricycle to the arena.*

https://github.com/user-attachments/assets/19ab78f5-d125-436d-a4d8-e8e269528cc7

</td>
<td width="50%" valign="top">

**Uma entrega inteira, sem cortes:** três tacacás da Tia Nazaré até a Cidade Garantido. *One full delivery, no cuts: three bowls of tacacá for Cidade Garantido.*

https://github.com/user-attachments/assets/e0fd01d1-0c40-4d98-89fb-877f007f3f6b

</td>
</tr>
</table>

### 💙 Caprichoso

<table>
<tr>
<td width="50%" valign="top">

**Um resumo em 26 segundos:** da Francesa ao Bumbódromo. *The short version: from the Francesa waterfront to the arena.*

https://github.com/user-attachments/assets/76c9f220-068d-4ccf-bdc3-5c21c565c685

</td>
<td width="50%" valign="top">

**Uma entrega inteira, sem cortes:** seis paneiros de açaí do Porto da Francesa até a Dona Neuza. *One full delivery, no cuts: six baskets of açaí for Dona Neuza.*

https://github.com/user-attachments/assets/6f6efaa8-5993-43ee-9116-38ae16f97cc6

</td>
</tr>
</table>

## Jogar / Play

### Rodar localmente / Run locally

Para rodar localmente, precisa de [Node.js](https://nodejs.org) 20.19 ou mais novo e um navegador com WebGL 2.

```bash
npm install
npm run dev        # http://localhost:5173
```

Versão final: `npm run build` gera um site estático em `dist/`, que roda em qualquer hospedagem (GitHub Pages, itch.io, Netlify...). `npm run preview` serve essa versão localmente.

### Sem internet / Offline

![Modo avião no Android, com o botão Instalar; os três passos no iPhone; o ícone do jogo; e o jogo aberto sem internet, com o aviso Pronto pra voar](docs/modo-aviao.jpg)

Vai pegar avião, barco ou ramal sem sinal? Abre o jogo antes, com internet, e toca em **Jogar sem internet** na tela inicial. São uns 51 MB, incluindo as 20 toadas do rádio.

| Aparelho | Como faz |
| --- | --- |
| Android | **Jogar sem internet → Instalar**. O ícone vai pra tela inicial, com os jogos salvos e tudo |
| iPhone e iPad | **Compartilhar → Adicionar à Tela de Início**. Depois abre pelo ícone novo, **ainda com internet**, e espera aparecer **Pronto pra voar**: o app não aproveita o que o Safari já baixou |
| Sem instalar | Também dá: é só abrir o mesmo endereço no mesmo navegador. No iPhone não confia nisso, que o Safari joga tudo fora depois de uma semana sem visita |

No iPhone o app tem garagem própria: os jogos salvos no Safari continuam no Safari, e o app começa vazio.

**Versão nova:** o jogo procura atualizações ao abrir, ao voltar do segundo plano e quando a internet volta. A nova versão entra no carregamento ou na tela inicial, nunca no meio de um frete. Pra conferir a versão instalada ou tentar de novo, vá ao fim de **Ajustes → Buscar atualização**.

*Open the game once while you are online and press **Play offline** on the title screen (about 51 MB including the 20 radio tracks). On Android, **Install** does the rest. On an iPhone, use Share → Add to Home Screen, then open the game from its new icon **while still online** until it says **Ready to fly**: the app does not share downloads or saved games with Safari. Updates are checked on launch, resume and reconnect. They apply during loading or at the title screen. Find the installed build and **Check for updates** at the bottom of **Settings**.*

## Como funciona / The loop

1. **Pega um frete**: vá até um marcador do mapa ou abra o *Zap do Frete* no celular. A linha amarela mostra o caminho da missão da história e do frete que você já aceitou. Pra ir a qualquer outro lugar, toque no minimapa e marque o destino no mapa grande: a linha leva até lá. Outro toque no pino tira a marca.
2. **Carrega e dirige**: a carga é física. Corda velha + curva forte = botijão rolando rua abaixo. Garrafão também. Corre atrás: ele só para quando cansa.
3. **Entrega e recebe**: rapidez, carga inteira, passageiro feliz e manobras aumentam o pagamento e as estrelas. O freguês sempre tem uma última palavra, boa ou não.
4. **Melhora o motocar** na Oficina do Seu Zeca: 11 peças que mudam a direção e o visual, mais pinturas, buzinas e enfeites. Cada peça, pintura, buzina e enfeite fica refletido no visual da máquina.
5. **Ganha fama**: cada nível libera um tipo de frete e uma missão da história, até a grande noite no Bumbódromo.
6. **Depois dos créditos**, volte à ilha e procure a estrela dourada no Zap. São mais cinco missões, inclusive para quem já levou o boi à arena em um save antigo.

**Depois do Festival / After the Festival**

O epílogo passa pelo [reaproveitamento das alegorias no artesanato](https://parintins.am.gov.br/noticia/prefeitura-de-parintins-e-sebrae-promovem-criacao-de-artesanato-infantil-e-sustentabilidade) e pelo [mel de abelhas sem ferrão do Macurany](https://parintins.am.gov.br/noticia/programa-de-meliponicultura-com-foco-no-aumento-da-producao-de-mel-e-ampliado-pela-prefeitura-de-parintins). Na Festa do Carmo, guie a [carreata do porto à Igreja de São José Operário](https://www.portalmarcossantos.com.br/2025/07/06/cirio-fluvial-recepciona-a-imagem-peregrina-de-nossa-senhora-do-carmo-na-chegada-a-manaus/). Passe pelos arcos sem parar e espere a fila na igreja. As curvas intermediárias são uma adaptação ao mapa. O [Círio até a Catedral](https://www.portalmarcossantos.com.br/2026/07/06/cirio-de-nossa-senhora-do-carmo-movimenta-parintins-e-marca-inicio-da-festa-da-padroeira/) é outro percurso, a pé. As duas últimas missões se inspiram na [distribuição de água e no Bingão da Santa](https://parintins.am.gov.br/noticia/prefeitura-parceira-da-diocese-de-parintins-na-realizacao-memoravel-da-procissao-de-nossa-senhora-do-carmo).

*After the credits, look for the gold star on your phone. Reclaim a float for a craft workshop, bring honey from Macurany, lead the motorcade from the port to São José Operário Church, supply water for the walkers and take Grandpa to bingo. The game adapts the turns between the real motorcade endpoints. The walk to the cathedral is a separate procession.*

| Frete | O que muda |
| --- | --- |
| Gás de cozinha | Várias casas, carga que rola, musiquinha do caminhão do gás |
| Encomenda expressa | Contra o relógio: caixa do avião, mala esquecida, tambor da Batucada ou da Marujada, TV consertada (quase) |
| Feira do dia | Banana pacovã, farinha do Uarini, frutas, cheiro-verde e castanha, com várias casas por viagem |
| Água e cerveja | Garrafão de vinte litros, que rola se cair, e engradado da *Penúltima*, que faz tlim-tlim na lombada e vira mosaico no asfalto. Saem da Distribuidora Goela Seca e de quem mais tiver gelo |
| Peixe e gelo | Perdem valor a cada segundo; o bodó vai vivo e aguenta mais |
| Quitutes | Tacacá (derrama nas curvas), bolinho de piracuí e x-caboquinho esfriam; flau (o din-din) derrete |
| Passageiros | Pedem drift, turbo e buzina no caminho e pagam gorjeta |
| Açaí | Derrama nas curvas |
| Racha | Corrida contra o Tonho Trovão, do boi contrário, pelas ruas ou na pista do aeroporto |
| Tour dos turistas | Paradas para foto, dirigindo macio |
| Mudança | Quatro tamanhos, um por carroceria: da rede com ventilador até a casa inteira, com cama arrumada, geladeira, fogão, central de ar e TV. Quanto maior, mais paga e mais balança |
| Alegorias | Peça gigante e frágil, com a cidade inteira olhando |

**Longe do centro:** três das nove ofertas do *Zap do Frete* saem sempre de fora do miolo da cidade, em rodízio. Duas vêm do aeroporto, do Balneário Cantagalo ou das comunidades da estrada de barro (Aninga, Parananema e Macurany), e uma das pontas da cidade: os currais, o Campinho da Baixa, o Ateliê Agulha Apressada e a Eletrônica Chiado Bom. No mapa, uma seta na borda aponta o frete que ficou fora da tela.

*Three of the nine offers always start away from downtown: two at the airport, the lake or the farming communities on the dirt roads, and one at the far ends of the street grid. On the map, an arrow at the edge points to jobs beyond the frame.*

**A rua fala:** quem tu passa perto, assusta, raspa ou atende responde num balão, conforme a hora, a chuva, a carga, a velocidade e o lado do boi. *(Everybody you get close to has something to say, depending on the hour, the rain, your load, your speed and your ox.)*

**Mudança por tamanho:** pequena (4 volumes), média (6), grande (9) e casa inteira (12), conforme a **Carroceria** da oficina. De vez em quando aparece uma maior do que cabe na tua, com cadeado, para dar vontade. Tudo fica empilhado de verdade: colchão embaixo, geladeira em cima da cama, ventilador girando no vento, e se cair o de baixo, o de cima desce. *(House moves come in four sizes, one per cargo bed tier. Everything is really stacked, and jugs and gas canisters roll away when they fall: chase them.)*

![Uma mudança por carroceria: colchão, mala e ventilador com corda velha; cama feita e central de ar na rede elástica; geladeira em cima da cama, com cinta catraca; e a casa inteira na gaiola, com sofá, geladeira, fogão e o ventilador no topo](docs/mudancas.jpg)

**Amarração:** a carga vai amarrada com o que tu tiver, e dá para ver de longe. Sem melhoria nenhuma é a **corda velha**, com um nó que ninguém desata: segura quem dirige com calma, mas cede em curva forte, lombada e freada brusca. Depois vêm a **rede elástica** (+35%), a **cinta catraca** (+75%) e a **gaiola de aço** com cabo e esticador (+187%), de onde quase nada escapa. *(Your load is tied down with whatever you own: old rope until you upgrade, then an elastic net, ratchet straps and a steel cage with cables. Old rope gives way in hard corners, over bumps and when you slam on the brakes. Hardly anything gets out of the cage.)*

![A mesma carga com cada amarração: corda velha com um nó em cima, rede elástica laranja, cintas com catraca, e a gaiola com cabos de aço](docs/amarracao.jpg)

**Lombada e valeta:** a maioria das quadras tem lombada, e muita esquina tem valeta, que é a lombada ao contrário. Quando chove ela enche, e demora a secar. Freia antes: com corda velha, a carga pula fora. *(Most blocks have a speed bump, many corners its opposite: a gutter that fills up when it rains.)*

### Enfeites / Extras

Na aba **Enfeites** da oficina dá para usar quantos quiser ao mesmo tempo; tocar de novo num que está em uso tira. Não mudam a direção, só o respeito. *(Wear as many as you like; press one again to take it off. Looks only.)*

![Os nove enfeites juntos, no motocar do Garantido e no do Caprichoso](docs/enfeites.jpg)

| Enfeite | O que é |
| --- | --- |
| Penas no guidão, testeira e leque de penas | Pena artificial nas cores do teu boi: no guidão, em volta do farol e nos cantos da carroceria |
| Colar de sementes | Açaí, tento e jarina no farol e na tampa traseira, com anel de tucumã |
| Franja de palha | Palha de caranã balançando debaixo da carroceria |
| Paneiro de arumã | Cesto trançado na lateral, com pacovã dentro |
| Faixa de grafismo | Losangos cor de urucum e jenipapo por cima de qualquer pintura |
| Par de remos | Pintados à mão, em pé ao lado da carroceria |
| Arara de madeira | Vermelha no Garantido, azul e amarela no Caprichoso, de olho na carga |

## Quem dirige e onde guarda / Your driver and your saves

![Três vagas de jogo salvo, a escolha da roupa, o espelho da oficina e a cunhantã na rua](docs/motorista.jpg)

**Motorista:** antes do primeiro dia tu escolhe sexo, pele, cabelo e roupa. Sem paciência? **Sortear** joga o dado e **Pular** fica com o curumim de sempre. Dá para mudar tudo depois, de graça, no **Espelho** da oficina.

**Dificuldade:** depois de escolher ou pular o visual, escolhe **Normal** ou **Difícil**. A escolha vale até o fim daquele jogo. Jogos antigos continuam no Normal. No Difícil, os prazos são cerca de 18% menores, as batidas causam 60% mais dano ao motocar e pesam mais na carga e no humor dos passageiros. A comida perde o frescor mais rápido e o Tonho acelera mais. Passou do prazo? Ainda tem 20 segundos antes de perder o frete, inclusive nas missões da história. Dá pra tentar de novo.

Dois ajustes valem pra qualquer jogo e mudam quando tu quiser. **Ajustes → Prazo folgado** triplica a espera depois do prazo: de 35 pra 105 segundos no Normal e de 20 pra 60 no Difícil. Em **Racha com o Tonho**, no *Clássico* ele desacelera quando está na frente e acelera no máximo 5% quando fica pra trás; no *Puro* cada um corre a sua corrida.

A ilha repara: é curumim ou cunhantã, motocarreiro ou motocarreira, Rei ou Rainha da Rampa, na boca do povo, no jornal, na camisa e na carroceria. Passageiro comenta o chapéu, a camisa e até a cor do cabelo. E ninguém aqui tem roupa na cor do contrário.

**Jogos salvos:** cabem três no mesmo aparelho, cada um com seu boi, seu motocar e seu motorista. **Continuar** abre o último que foi jogado. **Novo jogo** ocupa a primeira vaga livre e nunca apaga nada: para abrir espaço, só em **Jogos salvos → Apagar**. Quem já jogava encontra o progresso na vaga 1.

*Pick your driver's sex, skin, hair and clothes, roll the dice or skip; change it any time at the workshop's mirror. The story, the crowd and the lettering follow. Three save slots; existing progress is in slot 1.*

*Choose Normal or Hard after customizing or skipping the driver. Difficulty is permanent for that save. Older saves stay on Normal. Hard cuts deadlines by about 18%, increases vehicle damage by 60%, and makes cargo and passengers more sensitive to impacts. Food spoils faster and Tonho races faster. A 20-second grace period applies even to story jobs, which you can retry. In Settings, **Relaxed timers** triples the grace period on either difficulty. **Racing Tonho** offers Classic, where he slows down when ahead and gains at most 5% when behind, or Pure, with no adjustment.*

## Controles / Controls

| Ação | Teclado | Controle | 
| --- | --- | --- |
| Acelerar / frear e ré | W S ou ↑ ↓ | RT / LT |
| Travar o acelerador (acelerar ou frear solta) | Q | direcional direita |
| Virar | A D ou ← → | Analógico esquerdo |
| Freio de mão (drift) | Espaço | RB |
| Turbo Guaraná | Shift | A |
| Interagir (segure para abastecer) | E | X |
| Buzina | H | B |
| Celular: fretes e mapa | Tab ou M | Select |
| Câmera / olhar para trás | C / V | Y / LB |
| Olhar em volta | arrastar com o mouse | Analógico direito |
| Desvirar / voltar pra rua | R | R3 |
| Farol / rádio / modo foto | L / T / F | direcional cima: rádio |
| Tirar foto, no modo foto | Espaço | A |
| Pausa | Esc | Start |

No celular e no tablet os botões aparecem na tela. Com o celular em pé, o guidão fica acima do velocímetro. Pra deixar os controles do teu jeito, vai em **Ajustes → Posição dos botões → Ajustar botões**, arrasta cada um e toca em **Salvar**. O jogo guarda uma posição pra tela em pé e outra pra tela deitada.

*In portrait mode, the steering control sits above the speedometer. Open **Settings → Button layout → Move buttons**, drag the controls and tap **Save**. Portrait and landscape layouts are saved separately.*

Arrasta o dedo no motocar para olhar em volta. Soltou, a câmera volta para o caminho. No resto da tela o dedo não mexe na câmera: errar o guidão não tira teu olho da rua. No modo foto e na oficina, arrasta em qualquer lugar.

**Fotos:** toca na câmera **Foto** (ou F), arrasta para enquadrar e toca no botão vermelho. O olho **Visão** só troca a câmera de direção. A foto sai nítida, sem os botões nem os sinais dos fretes, e fica guardada no aparelho: a miniatura ao lado abre o álbum. **Compartilhar** abre a lista de apps do próprio celular, com WhatsApp, Instagram e, no iPhone, *Salvar Imagem*, que põe a foto na galeria. No Android quem faz isso é **Baixar**, no álbum. Limpar os dados do navegador apaga o álbum também, então manda antes as que tu quer guardar. *(Tap **Photo** or press F, drag to frame, then press the red button. The **View** eye only changes the driving view. Pictures leave out the buttons and the job markers, and stay on the device. Share opens the phone's own share sheet; on Android, Download in the album puts them in the gallery. Clearing the browser's data clears the album.)*

![Modo foto com o celular em pé, o álbum com os botões de compartilhar, baixar e apagar, e o modo foto com o celular deitado](docs/fotos.jpg)

**De fone:** gira a câmera quando uma moto passar ou um recreio cruzar a orla. Dá pra ouvir de que lado vem. Se a chuva parar, o chiado dos pneus continua até a pista secar.

**Rádio (T):** são 20 toadas do Bumbá Rush, só a base instrumental, dois minutos de cada. Toca uma do Garantido, uma do Caprichoso, e só repete depois de tocar todas. A cada troca aparecem o título e os compositores. Na oficina, as caixas maiores dão mais corpo ao baixo e aos tambores. Desliga o rádio na porta de um curral: ainda dá pra ouvir a Batucada do Garantido ou a Marujada de Guerra do Caprichoso. Os ensaios fazem parte dos **Efeitos**, não das **Toadas** do rádio.

Toca em **Rádio** na rua ou na pausa pra ligar ou desligar. *Tap **Radio** while driving or paused to switch it on or off. The two bois alternate in a fresh shuffle of 20 instrumental tracks from Bumbá Rush. The title and songwriters appear briefly when a track starts.*

Cansou o dedão? Empurra o acelerador para cima até o cadeado e solta: ele fica travado. Um toque nele ou no freio destrava.

**Bateria:** no celular o jogo desenha 60 quadros por segundo (45 em telas de 90 Hz) só com o motocar andando ou a câmera girando no dedo, 30 com ele parado, nos menus e nas conversas, e nenhum com o jogo pausado, o *Zap do Frete* ou o álbum de fotos aberto. Em **Ajustes → Poupar bateria**, *Ligado* segura tudo em 30 (no *Auto* isso acontece sozinho quando o aparelho não aguenta 60 ou, no Chrome do Android, com a bateria em 25% ou menos) e *Desligado* volta a acompanhar a tela.

Ficou preso? Segure a ré: o motocar volta pelo caminho por onde entrou. Se nem assim, toque em **Volta pra rua** ou use **Pausa → Chamar o guincho**.

## Por dentro / Under the hood

TypeScript, [three.js](https://threejs.org), [Rapier](https://rapier.rs) e Vite. Os modelos, texturas, músicas e efeitos são todos gerados por código, sem arquivos baixados. A exceção são as fontes Bungee e Baloo 2 (licença OFL), que vêm do Fontsource.

| Pasta | Conteúdo |
| --- | --- |
| `src/world` | Planta da cidade (`layout.ts`), relevo, ruas, casas, marcos, rio, céu e floresta |
| `src/gfx` | O visual de gibi: luz chapada (`toon.ts`), contorno a nanquim (`ink.ts`), paleta (`materials.ts`), os dois bois (`boi.ts` e `boiface.ts`) e os rostos (`face.ts`). Visibilidade (`visibility.ts`), recorte de malhas (`slices.ts`) e sombras (`shadows.ts`) |
| `src/vehicle` | Física do motocar (`sim.ts`), ajuste das peças (`tune.ts`), carga solta (`cargobay.ts`), as opções do motorista (`look.ts`) e modelos |
| `src/actors` | Trânsito, pedestres e torcida |
| `src/game` | Fretes, cardápio (`goods.ts`), mudanças (`moves.ts`), economia, história, ciclo do dia. Balanceamento em `data.ts` e `tune.ts`. As falas: fregueses (`cast.ts`), despedidas (`farewells.ts`) e rua (`chatter.ts`) |
| `src/app` | O que liga o jogo ao navegador: montagem da cidade, ajustes e a cópia para jogar sem internet (`offline.ts` na página, `sw.ts` no service worker) |
| `src/core` | O que todo o resto usa: renderização (`engine.ts`), ritmo dos quadros (`pace.ts`), controles, idioma e matemática |
| `src/ui`, `src/audio`, `src/fx` | Interface, rádio, som sintetizado e efeitos |
| `dev/` | Bancadas para ver cada módulo isolado, por exemplo `/dev/motocar.html` |

### Renderização no celular / Mobile rendering

Quando a câmera enquadra só o palco dentro do curral, o jogo deixa de desenhar a rua lá fora. Virou a câmera pra uma abertura? A rua volta a aparecer. Pela cidade, o jogo usa as paredes opacas pra descobrir o que está escondido, sem tapar portas nem janelas. As sombras são calculadas à parte: até uma árvore fora da tela pode fazer sombra no caminho.

*The renderer skips scenery hidden behind solid walls. On devices with `WEBGL_multi_draw`, it can draw several visible sections of a mesh in one call. Other devices use ordinary WebGL 2 draws. Both paths preserve the same visual detail.*

### Testes / Tests

```bash
npm test            # física, fretes e um robô que joga a campanha inteira sem abrir o navegador
npm run typecheck
npm run test:fps -- ../versao-anterior/dist  # depois de npm run build nas duas versões
node tools/shot.mjs --url /dev/map.html --out mapa.png   # captura de tela sem placa de vídeo
```

O Pages só publica se passarem os testes e a comparação de FPS com a última versão publicada da `main`. O Chrome percorre a orla do Mercado de dia e a rua do Zeca Xibelão à noite, com trânsito e pedestres, em qualidade baixa a 640 × 360. Cada trecho usa a mediana de três medições. Se cair mais de 15%, a ordem das versões é invertida e a média das duas rodadas decide. O CI usa WebGL por software, não mede o FPS de um iPhone. Para rodar localmente, use o Chrome instalado ou defina `CHROME_PATH`.

### Parintins Viva · teste local / Local scenarios

Ensaios: [Garantido e Batucada](http://localhost:5173/?dev=viva&ensaio=garantido) · [Caprichoso e Marujada de Guerra](http://localhost:5173/?dev=viva&ensaio=caprichoso). Alterne entre **Palco** e **Rua** e toque em **Ritmistas** para ver os surdos, as caixinhas, os rocás e as palminhas de perto. **Dirigir** devolve o guidão em frente à barreira. Com o boi na rua, passe pelo lado, junto ao muro. O volume do ensaio fica em **Efeitos**.

Com `npm run dev`, abra [o seletor de cenas](http://localhost:5173/?dev=viva). Escolha um pedido do Zap, um evento na rua ou um reencontro. Para os pedidos no caminho, saia do embarque e dirija uns 40 m. Recarregue para escolher outra cena. A prévia não lê nem altera as vagas de jogo salvo. Para servir a prévia a partir de `dist`, use `npm run build -- --mode viva`; a compilação normal não inclui o seletor.

*Run `npm run dev` and open `/?dev=viva`. Pick a request, a street event or a returning customer. Drive about 40 m after pickup for mid-trip requests. Reload to choose another scene. The picker uses no save slots and is excluded from normal releases.*

### Métricas de uso / Usage analytics

Em **Ajustes → Métricas de uso**, dá pra desligar o envio de eventos ao PostHog. O jogo respeita o Do Not Track e não grava sessões, fotos ou o conteúdo dos jogos salvos. O PostHog usa um identificador local do navegador.

*Turn tracking off in **Settings → Usage analytics**. The game respects Do Not Track. PostHog uses a browser-local identifier; session recording and automatic click capture are off.*

The [Motocar dashboard](https://us.posthog.com/project/560040/dashboard/2567998) filters on `game = motocar`. The [Bumbá Rush dashboard](https://us.posthog.com/project/560040/dashboard/2568014) uses `game = bumbarush` and includes older untagged events from `bumbarush.com`. `sister_game_clicked` records the outbound menu click and `destination_game`, not a confirmed arrival or a shared player identity.

GitHub Pages builds use the public `VITE_POSTHOG_KEY` and `VITE_POSTHOG_HOST` repository variables. Without a project token, tracking stays off. Local play and development builds are excluded unless `VITE_POSTHOG_ENABLE_DEV=true`; use a test project for that. Never put personal API keys in `VITE_*` variables.

### Cópia offline / Offline copy

O service worker só existe na versão final: com `npm run dev` tudo vem direto do disco. `npm run build` anota em `dist/sw.js` cada arquivo gerado (`tools/offline.ts`), então código, estilo ou fonte nova entra na cópia sozinho. Só o que está em `public/` fica de fora. Para conferir se o jogo ainda abre sem rede:

```bash
npm run build && npm run preview                                             # deixa rodando
node tools/shot.mjs --base http://localhost:4173 --offline --out aviao.png   # em outro terminal
```

Não tire o `sw.js` do ar sem pôr no lugar um que se desinstale: quem já tem a cópia ficaria preso nela, sem nunca mais ver versão nova. *(Never just delete `sw.js` from the site: players who have the copy would be stuck with it.)*

O ícone é desenhado em `/dev/icon.html` com a arte do logo; o comando que gera os arquivos está no começo de `dev/icon.ts`.

*The service worker only exists in the final build, which lists every generated file in it, so new code and fonts are kept offline by themselves; files in `public/` are not.*

### Bancada de som / Sound bench

Com `npm run dev`, abra `/dev/audio.html?pages=island` e toque numa faixa para ouvir ou parar. São cinco cenas renderizadas pela mesma mesa do jogo: uma moto passando, pneus no seco e no molhado, a orla e os dois currais. Para mexer nos controles em tempo real, abra `/dev/audio.html?live` e clique em **ligar som**.

*Click a strip to play or stop a stereo scene. The full bench at `/dev/audio.html` checks the mix at 48 kHz; use `?rate=44100` or `?rate=96000` for other device rates. Results are in `window.__report`.*

### Item novo no cardápio / Adding goods

Os saves não guardam nada sobre as entregas, então dá para criar, renomear e tirar itens sem estragar o progresso de ninguém. *(Saves never mention goods, so items can be added, renamed or removed freely.)*

1. **Item**: uma entrada em `GOODS` (`src/game/goods.ts`) diz o nome, quem vende, quem compra, quantos cabem, se esfria ou derrete, quanto paga, o que o freguês fala e como ele se despede (`bye` e `sorry`). Com `far`, um lugar com nome pode ficar mais longe do que uma casa qualquer. Se ele usa uma carga que já existe, acabou aqui.
2. **Modelo novo**: o nome em `CargoKind` e as medidas em `CARGO` (`src/vehicle/contracts.ts`), mais o modelo em `src/vehicle/cargo`. Em `CARGO`, `rolls` faz o que é redondo deitar e sair rolando quando cai, `parts` descreve o que não tem o topo reto (dá para pôr coisa em cima da cama, não da cabeceira) e `aside` encosta na grade. As cordas seguem a forma do modelo sozinhas; se ele tem alça, antena ou outra coisa que não se amarra por cima, devolva também `tied`, a altura em que elas passam. O `npm run typecheck` aponta o que faltar. Veja o resultado em `/dev/cargo.html`, ou uma carga empilhada com `__load(['cama', 'geladeira', 'ventilador'])` no console. Já amarrada, em `/dev/motocar.html`: `__car(0, 'STOCK', { straps: 1 }); __carry(0, ['cama', 'geladeira']); __shot('load')`.
3. **Loja nova**: uma entrada em `SHOPS` (`src/world/shops.ts`) com nome, lugar e placa. Ela ocupa a loja que já existe mais perto dali, sem mexer no resto da cidade. Se não vende comida, ponha também o `kind`.
4. **Missão longe do centro**: ponha o `id` do lugar em um grupo de `OUTPOSTS` (`src/game/jobs.ts`) e ele entra no rodízio; `ROSTER` diz quantas ofertas saem de cada grupo e em que ordem aparecem. Lugar novo vai no fim de `PLACE_SEEDS` (`src/world/layout.ts`), na beira de uma rua que já existe. Não crie nem reordene ruas: as penas já achadas nos saves dependem delas.
5. **Mudança**: uma linha em `loads`, no tamanho certo de `MOVES` (`src/game/moves.ts`), com o que ocupa mais chão primeiro. Os `slots` somados precisam caber naquela carroceria.
6. `npm test` pega cada item no fornecedor e entrega no freguês, partindo de um save antigo de verdade.

### Fala nova / Adding lines

Toda fala tem português e inglês, e nada disso vai para o save. *(Every line comes in both languages; none of it is ever saved.)*

| Onde | O que é | Tamanho |
| --- | --- | --- |
| `STREET` e vizinhas, em `chatter.ts` | O que a rua diz. Cada regra tem quando vale, o peso e as falas: `on(9, (m) => m.rain, T('Que toró!', 'What a downpour!'))` | até 48 letras: cabe em duas linhas no celular |
| `farewells.ts` | A última palavra por tipo de frete, destino e situação | até 130 letras |
| `CLIENTS` e `TOURISTS`, em `cast.ts` | Freguês novo: nome, tipo, `seed` do rosto e a despedida só dele | até 130 letras |

O mesmo `seed` desenha a pessoa na porta e o retrato na conversa. Para escolher um rosto, abra `/dev/ui.html?screen=cast`; para ver cada um debaixo do próprio retrato, `/dev/likeness.html` (`__locals(5)` no console mostra os cinco seguintes). `npm test` confere os tamanhos.

### Enfeite novo / Adding an accessory

1. O `id` em `AccessoryId` (`src/vehicle/contracts.ts`), mais nome, preço e frase em `ACCESSORIES` (`src/game/data.ts`) e um ícone com o mesmo `id` em `src/ui/icons.ts`.
2. O modelo em `src/vehicle/model/accessories.ts`. Veja em `/dev/motocar.html`, por exemplo com `__car(0, 'MID', { accessories: ['arara'] }); __shot('rear')` no console.
3. `npm test` confere se ele aparece, se sai e se não invade o espaço da carga com nenhuma carroceria, cobertura ou caixa de som.

Só mexa em `KEY` ou no `v` do save (`src/game/progress.ts`) com uma migração: `ownedPaints`, `ownedHorns`, `ownedAccessories`, `look` e `storyDone` ficam gravados, então pinturas, buzinas, enfeites e opções do motorista não podem mudar de `id`, e missões novas entram no fim de `STORY`. O prólogo (`PROLOGUE`) usa `pedalDone` separado: quem já tinha um save sem esse campo mantém o motocar. A vaga 1 usa a `KEY` de quando só existia uma; as outras acrescentam `-2` e `-3`.

### Cabelo ou roupa nova / Adding looks

1. **Opção**: uma entrada em `src/vehicle/look.ts` com nome, cor (se for cor) e a chance de sair no sorteio. Cores não precisam de mais nada.
2. **Modelo**: cabelo em `hair.ts`, chapéu em `hats.ts`, estampa em `wardrobe.ts` e corte em `rider.ts`, todos em `src/vehicle/model`. Todo cabelo precisa funcionar solto, debaixo de chapéu e no que sobra do capacete.
3. **Desenho**: o mesmo em `src/ui/driver.ts`, para os retratos e o motocar dos menus. As medidas são as mesmas do modelo, em `src/gfx/face.ts`: compare os dois em `/dev/likeness.html`, com `__drivers([{ hair: 'liso', hat: 'nada' }])`.
4. Confira em `/dev/motocar.html` (`__cast([{ hair: 'liso' }, …])` e `__line('bust', 0, 4)` no console) e em `/dev/ui.html?screen=wardrobe`. O `npm test` reclama de opção que não aparece no modelo e de motorista com triângulos demais.

### Texto que fala com quem dirige / Lines about the driver

Escreva as duas formas entre chaves, a dele e a dela: `Bora, man{o|a}!`, `{Rei|Rainha} da Rampa`. O `tr()` escolhe a certa em qualquer lugar do jogo, também em inglês (`{man|girl}`). *(Anything said to or about the driver carries both forms.)*

## Sobre a cidade / About the setting

O mapa é uma Parintins estilizada, não uma reprodução fiel: ruas, distâncias e lojas foram adaptadas para o jogo, e os personagens e comércios são inventados. Os lugares de verdade levam o nome que a cidade usa: Cidade Garantido (com o Curral Lindolfo Monteverde), Curral Zeca Xibelão, Galpão Mestre Jair Mendes, Praça Cristo Redentor, Mercado Municipal Leopoldo Neves e as comunidades do Aninga, do Parananema e do Macurany, com suas hortas e castanheiras. Quem toca é a Batucada do Garantido e a Marujada de Guerra do Caprichoso. Os créditos das toadas do rádio estão em [src/audio/playlist.ts](src/audio/playlist.ts). A música dos menus, da oficina, do racha e da arena é original do jogo.

Os enfeites juntam duas coisas de verdade: os triciclos que a cidade veste para o Festival, nas cores do boi e com bichos da Amazônia, e os materiais do artesanato de Parintins e da Feira de Artesanato Indígena, que são semente, fibra, madeira e pena artificial. As penas são artificiais de propósito: vender pena de animal silvestre é crime (Lei 9.605/1998), como lembra a campanha *Turismo sem Penas*. O grafismo do jogo é uma geometria genérica, não copia o desenho de nenhum povo, e objetos sagrados, como o porantim e as luvas da tucandeira dos Sateré-Mawé, ficaram de fora.

Garantido e Caprichoso aparecem como homenagem ao Festival Folclórico de Parintins; este projeto não tem vínculo com as associações dos bois.
