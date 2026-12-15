# MesaLivre — reservas de mesas para restaurante pequeno

Mapa visual do salão, reservas por turno e fila de espera inteligente, em
HTML, CSS e JavaScript puro — sem build, sem frameworks e sem dependências
(além das fontes do Google Fonts). Todos os nomes, telefones e reservas
exibidos são **fictícios**, criados apenas para a demonstração.

## O problema que resolve

Restaurantes pequenos costumam controlar reservas no caderno, no WhatsApp ou
de cabeça. O resultado é conhecido: mesa prometida para dois grupos, cliente
esperando na porta sem saber quanto falta, e mesa vaga enquanto há gente na
fila porque ninguém ligou os pontos.

O MesaLivre coloca o salão inteiro numa tela só:

- o cliente (ou o atendente) **vê** quais mesas estão livres, reservadas ou
  ocupadas, em cada área do restaurante;
- a reserva é feita tocando na mesa, com a capacidade conferida na hora;
- quando não há mesa para o grupo, a **fila de espera** guarda a ordem e,
  ao liberar uma mesa, chama automaticamente o primeiro grupo que cabe nela;
- o restaurante acompanha a ocupação do turno e gerencia as reservas num
  painel simples.

## Funcionalidades

- **Mapa visual do salão** desenhado em CSS: 13 mesas de 2, 4, 6 e 8 lugares
  distribuídas em **salão, varanda e balcão**, com cadeiras, janelas, plantas,
  tapete, balcão de madeira e portas da cozinha/entrada. Cada mesa muda de cor
  conforme o status: **livre** (verde), **reservada** (âmbar), **ocupada**
  (vinho) e **fila chamada** (dourado pulsante).
- **Data, turno e horário**: seleção de data, turno de **almoço** (11h30–15h)
  ou **jantar** (18h–23h) e horário da reserva. A disponibilidade muda por
  data + turno: reservas fictícias determinísticas (a mesma data sempre gera
  o mesmo salão) somadas às reservas feitas pelo usuário.
- **Filtro por tamanho do grupo**: mesas livres menores que o grupo ficam
  apagadas no mapa, e o topo informa quantas mesas adequadas restam.
- **Reserva em um toque**: clicar numa mesa livre abre o formulário (nome,
  nº de pessoas validado contra a capacidade da mesa, telefone fictício e
  observações) e gera uma **confirmação com código de reserva** (ex.:
  `ML-K7P2`).
- **Fila de espera inteligente**: entrada com nome, nº de pessoas e telefone;
  painel com **posição e tempo estimado** de espera. Quando uma reserva é
  cancelada ou uma mesa é liberada, o **primeiro grupo compatível** com a
  capacidade da mesa é chamado, com destaque visual no mapa, na fila e no
  painel — a mesa fica segurada até confirmar a chegada ou desistir (e aí o
  próximo compatível é chamado).
- **Painel do restaurante**: ocupação do turno em %, lugares comprometidos,
  total de reservas, lista das reservas do turno com ações para **cancelar**,
  **marcar como ocupada** e **liberar a mesa**. Clicar numa mesa reservada ou
  ocupada no mapa também abre os detalhes com as mesmas ações.
- **Persistência em `localStorage`**: reservas do usuário, fila, cancelamentos
  e status marcados pelo painel sobrevivem ao recarregar a página. O botão
  “Restaurar demonstração” volta tudo ao estado inicial.
- **Responsivo e acessível**: layout que se reorganiza no celular, mesas como
  botões com rótulos descritivos, foco visível e respeito a
  `prefers-reduced-motion`.

## Identidade visual

Clima de **bistrô noturno**: fundo quase-preto esverdeado com vinho profundo,
**dourado/âmbar** como acento, tipografia serifada elegante (**Fraunces**) nos
títulos e **Manrope** no texto. O mapa do salão é a peça central, emoldurado
como uma planta arquitetônica, ao lado do “livro de reservas” com os passos e
a fila.

## Tecnologias

- HTML5 semântico (incl. `<dialog>` nativo para reserva e detalhes)
- CSS3 puro (grid, flex, gradientes, animações, media queries)
- JavaScript puro (ES2020+), sem bibliotecas
- `localStorage` para persistência
- Google Fonts (Fraunces + Manrope) — única dependência externa

## Como rodar

Não precisa instalar nada. Basta abrir o `index.html` no navegador — ou, para
evitar qualquer restrição de arquivo local, servir a pasta:

```bash
cd mesa-livre
python3 -m http.server 8000
# abra http://localhost:8000
```

### Roteiro rápido para testar

1. Troque a data e alterne entre **Almoço** e **Jantar** — o mapa muda.
2. Toque numa mesa verde, preencha a reserva e guarde o código gerado.
3. Tente reservar uma mesa de 2 para 5 pessoas: a validação barra.
4. Entre na **fila** com um grupo de 4 no jantar de hoje.
5. No **painel**, cancele uma reserva de mesa de 4 ou mais lugares: o primeiro
   grupo compatível da fila é chamado e a mesa pulsa em dourado.
6. Confirme a chegada, marque como ocupada, libere a mesa e recarregue a
   página — tudo continua salvo.

## Estrutura

```text
mesa-livre/
├── index.html   # estrutura da página e diálogos
├── styles.css   # identidade visual e desenho do salão
├── script.js    # estado, disponibilidade, reservas, fila e painel
└── README.md
```

## Ideias futuras

- **Backend de verdade** (API + banco) para reservas compartilhadas entre
  dispositivos, com confirmação por WhatsApp/e-mail.
- **Horários com duração**: bloquear a mesa por janela de tempo (ex.: 2h) em
  vez do turno inteiro, permitindo girar a mesa no mesmo turno.
- **Mapa editável**: arrastar mesas, juntar mesas para grupos grandes e salvar
  a planta de cada restaurante.
- **Lembretes e no-show**: confirmação automática antes do horário e liberação
  da mesa após tolerância.
- **Relatórios**: ocupação por dia da semana, horários de pico, tempo médio de
  espera da fila e taxa de cancelamento — dados para decidir escala da equipe.
- **Multi-restaurante** com login do dono e página pública de reservas por
  link/QR code na porta.
