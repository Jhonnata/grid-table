# @algures/grid-table

Componente de tabela para Angular com subtabelas, edição de células e estado com NgRx Signals.

## Instalação

```bash
npm install @algures/grid-table
```

O projeto que utiliza a biblioteca deve fornecer as dependências Angular, `@ngrx/signals`, `moment` e `rxjs` declaradas como `peerDependencies` no pacote.

### Datepicker: teclado e validação

O calendário aceita setas (dias/semanas), Home/End (início/fim da semana), PageUp/PageDown (meses), Enter para selecionar e Esc para fechar o overlay. Ao fechar, o foco volta ao elemento que abriu o calendário, se ainda estiver na página. Os limites `min-date` e `max-date` também restringem a navegação.

Com a demo disponível em `http://localhost:4300/`, execute `node grid-table/performance/datepicker-playwright.cjs` a partir da raiz do workspace para validar o editor real. `node grid-table/performance/datepicker-benchmark.cjs` mede exclusivamente a mudança de mês (mediana e p95), sem incluir a abertura do editor. Defina `GRID_DEMO_URL` para apontar para uma demo servida a partir do build de produção; os tempos de desenvolvimento e de produção não devem ser comparados diretamente.

### Instalação direta pelo GitHub

Também é possível instalar uma tag diretamente do repositório. Nesse caso, o script `prepare` compila a biblioteca durante a instalação.

```bash
npm install github:Jhonnata/grid-table#v0.0.9
```

## Rodando a demonstração

O workspace `COMPONENTS` tem o app `grid-table-demo`, que exibe o `nifty-grid-table` com dados fictícios.

```powershell
cd C:\PROJECTS\ANGULAR\COMPONENTS
npm install
npx nx serve grid-table-demo      # http://localhost:4200
npx nx build grid-table-demo      # build do app de demonstração
npx nx build grid-table           # build da biblioteca (dist/grid-table)
```

Também é possível usar `npm run serve:grid-table-demo`.

### Exemplo completo de cursos, currículos e valores

A demo inclui a seção **Configuração de cursos e valores**, acessível pelo link no topo ou por `http://localhost:4300/#pricing-demo`. Ela demonstra os estados Rascunho, Em andamento e Publicado, cálculos da planilha de pagamento, parâmetros compartilhados, financiamentos, convênios, 800 polos com exceções e prévia/exportação LY_CUST. Os dados são persistidos pela API `/pricing` no JSON Server. Veja o [guia do exemplo](../grid-table-demo/src/app/pricing/README.md) para fórmulas, rotas e testes.

## Aparência e cabeçalhos

```html
<grid-table theme="purple" appearance="clean" header-style="muted"
            [columns]="columns" [data]="rows" />
```

`appearance="clean"` remove a faixa colorida e as divisórias verticais e aplica cabeçalhos suaves em maiúsculas. O espaçamento é controlado separadamente por `density`. O exemplo “Tabela limpa — sem faixa lateral” está no app `grid-table-demo`.

`header-style="muted"` também funciona sem mudar a aparência. O padrão é `appearance="grid"`, sem faixa lateral.

Ficam **desligados por padrão** e aceitam as três formas (`footer`, `footer="true"` ou `[footer]="true"`):

| Opção | O que liga |
| --- | --- |
| `row-accent` | Faixa colorida na lateral das linhas |
| `footer` (ou `show-footer`) | Rodapé, com o texto de `copyright` |
| `emit-row-clicked` | Evento `(rowClicked)` ao clicar na linha |
| `enable-cell-navigation` | Navegação e seleção de células por teclado e mouse (a edição por duplo clique funciona sem ela) |

```html
<grid-table footer="true" emit-row-clicked="true" [columns]="columns" [data]="rows" />
```

As linhas alteradas pela tabela recebem o atributo `data-edited="true"`. Para mostrar nelas um ponto e um destaque na borda, use `[show-edited-indicator]="true"` (vale também para a sub-table); por padrão fica desligado.

A cor padrão é **cinza** (`theme="gray"`). O input `theme` altera a faixa lateral, foco, seleção e demais destaques sem mudar os dados ou o tipo da tabela. Opções disponíveis: `gray`, `gray-medium`, `brand`, `primary`, `success`, `mint`, `teal`, `purple`, `orange`, `warning`, `danger`, `navy-blue`, `dark-blue`, `slate-blue`, `steel-blue` e `default` (alias de cinza). O tema `brand` usa os tokens opcionais `--ngt-brand-primary` e `--ngt-brand-primary-subtle`.

Os aspectos podem ser combinados livremente:

| Objetivo | Configuração |
| --- | --- |
| Grade clássica cinza (padrão) | `theme="gray" appearance="grid" header-style="default"` |
| Board compacta colorida | `theme="primary" appearance="grid" header-style="board"` |
| Tabela limpa | `appearance="clean" header-style="muted"` |
| Grade com faixa lateral | `appearance="grid" row-accent="true"` |
| Tabela básica, com divisórias horizontais | `appearance="basic"` |
| Linhas alternadas | `appearance="striped"` |
| Destaque ao passar o mouse | `appearance="hover"` |
| Tabela compacta | `appearance="small"` |
| Sem bordas | `appearance="borderless"` |
| Bordas em todas as células | `appearance="bordered"` |
| Painel suave (cabeçalho claro em caixa alta, só divisórias horizontais) | `appearance="soft"` |
| Cartão (tabela e paginação num cartão com sombra, linha selecionada com faixa do tema e "1–25 de 130") | `appearance="card"` |

As variantes `basic`, `striped`, `hover`, `small`, `borderless` e `bordered` seguem os estilos das [tabelas estáticas do Nifty](https://preview.themeon.net/nifty/tables/static-tables/). Elas usam cabeçalhos neutros e removem a faixa lateral. Também se aplicam às subtabelas. `small` usa a densidade compacta por padrão; `striped` ativa as linhas alternadas. `[hover-rows]="true|false"` controla o destaque ao passar o mouse: ele fica ativo por padrão em `grid`, `clean`, `hover`, `soft` e `card`. As demais variantes só o ativam quando solicitado. As opções `theme`, `density`, `header-style` e `striped-rows` continuam combináveis.

```html
<grid-table appearance="bordered" [striped-rows]="true" [hover-rows]="true"
            [columns]="columns" [data]="rows" />
```

### Aparência `card`

Tabela e paginação ficam num mesmo cartão (borda, cantos de 12px e sombra leve). O cabeçalho é claro, em caixa alta e alinhado à esquerda,
há só divisórias horizontais e a linha selecionada recebe o fundo e uma faixa à esquerda na cor do tema. A paginação mostra a faixa da
página ("26–50 de 130") à esquerda e, à direita, os botões (‹ 1 2 3 ›) e, com `[show-per-page]="true"`, "Por página" com o seletor. O
destaque ao passar o mouse vem ligado.

```html
<grid-table theme="brand" appearance="card" [per-page]="25" [show-per-page]="true" [per-page-options]="[25, 50, 100]"
            [columns]="columns" [data]="rows" />
```

- `pagination-summary`: mostra a faixa "1–25 de 130" em qualquer aparência (`true`) ou a esconde na `card` (`false`). Sem valor, só a `card` mostra.
- Cores ajustáveis por tokens, com as do tema como padrão (funcionam também com `html[data-theme="dark"]`): `--ngt-card-bg`, `--ngt-card-border`,
  `--ngt-card-shadow`, `--ngt-card-header-bg`, `--ngt-card-header-color`, `--ngt-card-footer-bg`, `--ngt-card-row-hover` e `--ngt-card-row-selected`.

### Colunas da sub-tabela por linha

`[sub-columns]` vale para todas as sub-tabelas. Quando cada linha tem colunas próprias (ex.: um curso com 18x e 24x e outro com 10x e 12x),
`[sub-columns-for]` recebe a linha e as colunas de `sub-columns` e devolve as daquela linha; os templates (`nifty-subgrid-column`) continuam
declarados para todas. A resposta fica guardada por linha enquanto a linha, a função e `sub-columns` não mudam.

```ts
readonly colunasDaLinha = (curso: IGridRow, todas: IGridColumn[]) =>
  todas.filter(coluna => coluna.columnDef === 'convenio' || curso['formas'].includes(coluna.columnDef));
```

```html
<grid-table [has-sub-items]="true" [sub-columns]="subColumns" [sub-columns-for]="colunasDaLinha" [columns]="columns" [data]="rows" />
```

### Tema de marca configurável

Para usar as cores de um projeto, defina os tokens de marca no elemento ou em uma folha de estilos e use `theme="brand"`:

```html
<grid-table theme="brand" style="--ngt-brand-primary: #4263eb; --ngt-brand-primary-subtle: #edf2ff" />
```

O seletor de seleção exportado usa `<ngt-select-box>` e classes CSS `ngt-select-*`.

As opções são ortogonais e podem ser combinadas:

- `density="compact"`: linhas de 32 px para alta densidade.
- `density="default"`: densidade padrão de 36 px.
- `density="comfortable"`: linhas de 52 px para leitura confortável.
- `[striped-rows]="true"`: alterna suavemente o fundo das linhas.
- `appearance="grid"`: bordas completas, indicado para conferência e relatórios.
- `appearance="clean"`: remove faixas e divisórias verticais, inclusive em subtabelas (a faixa da sub-tabela fica enquanto houver conectores).
- `header-style="default|muted|board"`: alterna o vocabulário visual do cabeçalho.
- `[subtable-connectors]="true"` (padrão): exibe os conectores de árvore, o recuo hierárquico e, onde eles terminam, a faixa na cor do tema à esquerda da sub-tabela, com as bordas de cima e de baixo, em qualquer aparência e com ou sem `row-accent`. Use `false` para uma subtable plana. A opção é independente de `appearance`, portanto a tabela limpa pode ser usada com ou sem a árvore lateral; sem conectores, o componente adiciona padding interno e separação da paginação.
- `[sub-row-selection]="true"`: adiciona uma coluna opcional de checkbox à subtable, incluindo seleção de todas as linhas visíveis. `(subSelectionChanged)` emite `{parentRow, selectedRows}`.
- `[comment-sub-item]="true"`: adiciona automaticamente a coluna opcional de comentários à subtable; não é necessário declarar a coluna em `subColumns`.
- Pesquisa e recarga são exibidas por padrão. Use `[show-search]="false"` e `[show-reload]="false"` na tabela principal, ou `[show-sub-search]="false"` e `[show-sub-reload]="false"` nas subtabelas, para ocultá-las.
- O footer vem desligado; ligue com `footer="true"` (ou `[show-footer]="true"`). Use `copyright="Copyright © 2026 Exemplo"` para texto fixo ou `[copyright]="signalCopyright()"` para um signal.

```html
<grid-table theme="brand" appearance="clean" density="compact"
            [striped-rows]="true" header-style="muted"
            [columns]="columns" [data]="rows" />
```

`header-style="board"` usa títulos centralizados, fundo branco, fonte regular e altura compacta, como uma tabela de tarefas. `column.headerDescription` adiciona um ícone de informação com tooltip. O app de demonstração usa esse estilo na tabela principal e suas subtabelas.

Os tooltips do grid incluem cores de fallback próprias (fundo escuro e texto claro), portanto continuam legíveis mesmo quando o aplicativo hospedeiro não carrega um tema global do Angular Material.

### Redimensionar colunas

Arraste a borda direita do header (mouse, caneta ou toque). Pelo teclado, foque o separador com Tab e use ←/→ (10 px), Shift+←/→ (50 px), Home/End (limites). Escape cancela o arraste. A largura é aplicada ao header, células, footer e posições de colunas fixas, sem ordenar a tabela nem alterar o array de colunas recebido.

```typescript
const columns: IGridColumn[] = [
  {field: 'nome', columnDef: 'nome', text: 'Tarefa', type: 'text', width: '240px', minWidth: 120, maxWidth: 600},
  {field: 'id', columnDef: 'acoes', text: 'Ações', type: 'text', width: '80px', resizable: false},
];
```

Desativado por padrão; `[resizable-columns]="true"` ativa em toda a tabela, incluindo subtabelas. O evento `(columnResized)` emite `{column, width, parentRow?}` ao finalizar. As larguras são locais à instância; para persistir preferências entre recriações, trate o evento no app. Subtabelas têm larguras independentes e identificam a linha pai nesse evento.

A tabela ocupa 100% do container. Colunas sem `width` dividem o espaço restante, com mínimo padrão de **30px**; `minWidth` permite reservar mais espaço. Colunas com `width`, classes de largura ou largura salva pelo redimensionamento mantêm seu tamanho. Cabeçalho, dados e footer usam a mesma largura total; se a soma dos mínimos ultrapassar o container, aparece rolagem horizontal. `maxWidth` limita o crescimento das colunas flexíveis, podendo deixar espaço livre quando todas alcançam seus limites. Se todas as colunas têm largura fixa, seus tamanhos são preservados. O redimensionamento por mouse ou teclado também permite reduzir a coluna até 30px, respeitando um `minWidth` maior quando definido.

### Rolagem horizontal

Por padrão (`scrollbar="overlay"`), a tabela e as sub-tabelas trocam a barra do navegador por um controle compacto na linha da
paginação, centrado no espaço livre: seta para a esquerda, trilho com o polegar e seta para a direita. Ele só aparece quando há o que
rolar e não ocupa altura além da linha da paginação. As setas rolam 60% da largura visível e funcionam pelo teclado; o trilho pode ser
clicado (o polegar vai até ali) ou arrastado; Shift+rodinha ou deslize lateral sobre ele rolam a tabela. Quando a linha da paginação
está abaixo da parte visível da página (tabela alta), o controle flutua no fim dela; com uma sub-tabela aberta nessa situação, só o
dela flutua. Com cores forçadas (alto contraste), volta a barra do navegador. `scrollbar="native"` mantém a barra do navegador.

```html
<grid-table scrollbar="native" [columns]="columns" [data]="rows" />
```

## Detalhes em painel lateral

### Ícones de comentários e atividades

As colunas `comment`, `activity` / `activities` e `details` usam ícones SVG próprios e mostram a quantidade de itens. Em `details`, o badge soma comentários e atividades; quantidades acima de 99 são exibidas como `99+`, com o valor completo no rótulo acessível.

Use `icon.class` para uma biblioteca de ícones por classe, ou `icon.template` para um SVG ou componente Angular. A mesma configuração é usada no cabeçalho e nas células, inclusive nas subtabelas. Os estilos e fontes de bibliotecas de ícones externas devem ser carregados pela aplicação.

```html
<ng-template #meuIcone let-row let-column="column">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
</ng-template>
```

```ts
// Obtenha o template com viewChild / ViewChild e atribua-o à coluna:
{field: 'activities', columnDef: 'activities', text: 'Atividades', type: 'activities',
 icon: {template: meuIcone}}

// Outra coluna pode usar as classes de uma fonte de ícones já carregada:
{field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment',
 icon: {class: 'fa-solid fa-comments'}}
```

O contexto do template oferece `row` como valor implícito e `column` como valor nomeado. No cabeçalho, `row` é `null`. O SVG é fornecido como template Angular, sem injetar HTML arbitrário.

O aside fica preso ao `body` e à lateral da janela, inclusive em tabelas longas. `[aside-side]="'left'"` o coloca à esquerda; o padrão é `right`. `column.options.asideSide` pode sobrescrever o lado por coluna. O painel destaca o nome e a referência do item. As colunas `comment`, `activities` (ou `activity`) e `details` mostram, respectivamente, só Comentários, só Atividades ou as duas abas. Cada coluna tem seu próprio ícone. A conversa usa cards com iniciais dos autores e mantém o campo de envio no rodapé. Ctrl/⌘+Enter envia. A aba Atividades lê `row.activities` por padrão (também reconhece `atividades`, `activity` e `history`) e apresenta uma linha do tempo; `column.options.activityField` permite apontar outro campo. Edições de células e switches, inclusive em massa e nas subtabelas, registram autor, data, campo, valor anterior e novo valor. `column.options.rowLabelField` personaliza o título e `column.options.author` define o autor dos novos comentários.

```html
<grid-table [columns]="columns" [data]="rows" aside-side="left" />
```

`comments-append-to` permanece disponível por compatibilidade, mas o aside usa sempre o overlay global do `body`. Adicionar/excluir comentários não fecha o painel; Escape, clique no backdrop ou Fechar encerram a sessão.

```typescript
const columns: IGridColumn[] = [
  {field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment'},
  {field: 'activities', columnDef: 'activities', text: 'Atividades', type: 'activities'},
  {field: 'comments', columnDef: 'details', text: 'Detalhes', type: 'details'},
];
```

Uma aba extra pode carregar um componente Angular, recebendo entradas da linha aberta:

```typescript
rowDetails: GridRowDetailsConfig = {
  customTab: {
    label: 'Ficha',
    component: FichaDoItemComponent,
    inputs: (row, parentRow) => ({item: row, parent: parentRow}),
    injector: this.injector, // opcional: providers da tela que abriu o aside
  },
};
```

### Persistência de comentários e atividades

Sem endpoint de atividades, o histórico é salvo automaticamente no `localStorage`. Comentários também usam `localStorage` quando não há endpoint específico nem persistência de linha (`remote`, adapter ou `persist-config`). Uma edição cancelada ou sem mudança de valor não gera atividade. Use IDs estáveis e `table-key`/`user-key` para recuperar o histórico após recarregar a página e isolar tabelas e usuários; subtabelas incluem a identidade do pai na chave.

Para usar APIs próprias, configure `[row-details]`:

```typescript
rowDetails: GridRowDetailsConfig = {
  author: () => usuario.nome,
  comments: {
    endpoint: '/api/gridComments',
    headers: () => ({Authorization: `Bearer ${token}`}),
  },
  activities: {
    endpoint: '/api/gridActivities',
    headers: () => ({Authorization: `Bearer ${token}`}),
  },
};
```

```html
<grid-table table-key="courses" user-key="ana"
            [columns]="columns" [data]="rows"
            [has-sub-items]="true" [sub-columns]="subColumns"
            [row-details]="rowDetails" />
```

As subtabelas herdam a configuração. `[sub-row-details]` permite endpoints/autor diferentes. Cada coleção pode configurar `params`, `itemsPath`, `queryBuilder(scope)` e `endpoint` como função `(row, parentRow) => string`. A demo usa `queryBuilder` com `_where` para preservar IDs string no JSON Server beta.15. Comentários com endpoint próprio não são enviados novamente no PATCH da linha.

**Contrato da API:**

- `GET /gridComments?tableKey=courses&rowId=1&parentRowId=` (e equivalente para atividades): retorna um array, `{items: [...]}` ou `{data: [...]}`. O carregamento ocorre ao abrir os detalhes.
- `POST /gridComments` e `POST /gridActivities`: recebe uma entrada com `tableKey`, `rowId`, `parentRowId`, `clientId`, `author`, `text` e `createdAt` ISO. Atividades também incluem `type`, `detail`, `field`, `oldValue` e `newValue` quando aplicáveis. Deve retornar a entrada criada com seu `id`.
- `DELETE /gridComments/:id`: remove o comentário; a exclusão gera uma atividade.

O backend deve filtrar pela combinação de `tableKey`, `rowId` e `parentRowId`. Nas subtabelas, o `tableKey` padrão recebe o sufixo `:sub`. `clientId` permanece igual ao repetir uma gravação e pode ser usado pelo backend para idempotência. As gravações de cada item são serializadas e o ID retornado pelo servidor é usado para excluir comentários. Falhas ficam visíveis no painel, com **Tentar novamente**, mantendo os dados em memória. O armazenamento local usa `ngt:row-details:{userKey}:{tableKey}:{parentRowId}:{rowId}`, com os segmentos codificados.

Históricos extensos exibem inicialmente 100 atividades e os 100 comentários mais recentes, com botões para mostrar mais. Os dados completos permanecem disponíveis. Isso limita o DOM inicial do painel sem descartar registros.

Para telas com dados sensíveis, `rowDetails.localStorage = false` desativa a leitura/gravação automática em armazenamento local; dados locais antigos não são removidos automaticamente. `column.trackActivity = false` impede que os valores dessa coluna sejam registrados no histórico. Esses controles não substituem autorização na API: o backend deve validar acesso à linha, identidade do autor e permissões de criação/exclusão.

**Demo:** todos os exemplos enviam comentários e atividades à API real em `http://localhost:3000/gridComments` e `/gridActivities`, inclusive quando as linhas são locais. Inicie `npm run serve:grid-table-api`; esse comando preserva o banco existente e adiciona as novas coleções quando necessário. O inicializador escuta somente no loopback, rejeita origens externas e evita recarregar o arquivo durante gravações concorrentes. Alterações manuais no banco exigem reiniciar a API. `npm run seed:grid-table-api` continua sendo a geração explícita de uma base nova. Para experimentar o fallback local, abra `?details=local` e use a **Tabela limpa**, que possui coluna de comentários e não tem persistência remota de linhas.

```powershell
npm run test:grid-table:details
```

Essa validação no Chrome cobre histórico de edições antes de abrir o painel, recarga completa da página, criação/exclusão de comentários, sub-table, falhas/retry de API e restauração por `localStorage`.

## DataSource REST e APIs

O modo remoto novo é opt-in e não substitui `[data]`, `[endpoint]` ou `[persist-config]` existentes. Com `[remote]`, o grid usa um adapter REST padrão: `GET` para leitura, `POST` para criação, `PATCH` parcial para edição e `DELETE` para exclusão.

```typescript
remote: GridRemoteConfig = {
  endpoint: '/api/courses',
  idField: 'id',
  headers: () => ({Authorization: `Bearer ${token}`}),
  dialect: 'rest', // rest | json-server | json-server-v1
};
```

```html
<grid-table [remote]="remote" [columns]="columns" />
```

Um adapter próprio pode assumir completamente a integração:

```html
<grid-table [data-source]="myAdapter" [columns]="columns" />
```

O contrato `GridDataAdapter` oferece `load`, `create`, `update` e `delete`. O componente também expõe `createRemoteRow()` e `deleteRemoteRow()`. O fluxo novo usa objetos JSON parciais no `PATCH`; JSON Patch permanece somente na configuração legada para compatibilidade.

### Catálogos remotos

Status, pessoa e `select` podem compartilhar catálogos nomeados, com headers, params, path de resposta, TTL e mapper:

```typescript
catalogs = {
  users: {endpoint: '/api/users', itemsPath: 'data.items'},
  courseStatuses: {
    endpoint: '/api/status-lists',
    itemsPath: 'items',
    listId: 'course-status',
    writeEndpoint: '/api/status-lists/course-status',
    writeMethod: 'patch'
  }
};

columns = [
  {field: 'ownerId', columnDef: 'owner', text: 'Responsável', type: 'person',
   options: {catalog: 'users', valueField: 'id', labelField: 'name'}},
  {field: 'status', columnDef: 'status', text: 'Situação', type: 'status',
   options: {catalog: 'courseStatuses', statusStorageKey: 'value', canEditStatusList: true}}
];
```

```html
<grid-table [catalogs]="catalogs" [columns]="columns" />
```

`writeEndpoint` pode ser diferente do endpoint de leitura. Quando `canEditStatusList` está habilitado, criar, editar ou excluir etiquetas envia o catálogo atualizado por `PATCH` (ou `PUT` via `writeMethod`). A resposta atualiza o cache compartilhado e o menu aberto.

### Schema, bootstrap e preferências

Uma tabela pode ser construída sem declarar colunas localmente:

```html
<grid-table
  [remote]="remote"
  definition-endpoint="/api/grid-definitions/courses"
  preferences-endpoint="/api/grid-preferences/me/courses"
  table-key="courses"
  user-key="me" />
```

Também é aceito `bootstrap-endpoint`, cuja resposta pode conter `definition`, `settings`, `preferences`, `catalogs` e a primeira `page`. Colunas locais com o mesmo `columnDef` sobrescrevem propriedades do schema remoto, preservando templates locais.

`configuration-headers` configura schema/preferências; quando omitido, os headers de `[remote]` são reutilizados. `settings-overrides` permite que o host force tema, aparência, densidade ou header acima dos valores remotos.

Preferências suportadas: ordem/visibilidade/largura de colunas, sort, page size, densidade, tema e aparência. O salvamento remoto usa `PATCH` com debounce; quando indisponível, o fallback opcional usa uma chave explícita `ngt:preferences:{userKey}:{tableKey}` no `localStorage`.

Subtables podem continuar usando `endpoint-sub-item`/`sub-persist-config` ou adotar o mesmo adapter com `[sub-remote]`, inclusive como função da linha pai.

### JSON Server

```powershell
# terminal 1
npm run serve:grid-table-api

# terminal 2
npm run serve:grid-table-demo
```

Abra `http://localhost:4200/?api=json-server`. A demo usa schema, dados, status, pessoas e preferências servidos por uma API REST real.

Na seção **Fontes de dados**, a mesma tabela pode ser alternada entre:

- **Dados locais**: `[data]="rows"`;
- **Endpoint REST**: `[remote]="remote"`;
- **DataSource próprio**: `[data-source]="myAdapter"`;
- **Schema remoto**: `definition-endpoint` mais endpoint de dados;
- **Bootstrap**: definição, settings, preferências, catálogos e primeira página em uma resposta.

Com `?api=json-server`, a demo inicia em **Endpoint REST**. A tabela remota usa os mesmos controles de aparência e oferece texto inline, moeda, pessoa, status, select, data, observações, switch, comentários, coluna calculada e ação customizada de exclusão. As subtabelas são carregadas via `sub-remote` ao expandir e têm paginação, edição, comentários e seleção independentes. O seed inclui 25 turmas para cada um dos primeiros 100 cursos; os demais demonstram o estado vazio.

O `queryBuilder` da demo usa `_where`/`contains`, compatível com o JSON Server beta.15 instalado, inclusive combinando a busca com `courseId`. Em factories de `sub-remote`, reutilize a configuração por ID do pai quando ela não depender dos demais campos: isso evita recarregar filhos ao editar o pai. A biblioteca memoriza o resultado por referência da linha e reavalia quando a linha ou a factory muda.

Falhas de carga aparecem com **Tentar novamente**, na tabela e na sub-table. Falhas de gravação mantêm o valor editado e o indicador de erro da célula; uma edição posterior pode ser salva normalmente. Os popups inicializam o rascunho antes de receber foco, evitando que uma digitação rápida seja substituída pelo valor original.

As preferências de visibilidade são aplicadas após o schema chegar, para que colunas remotas não sejam descartadas durante a troca de fonte. O bootstrap sincroniza a primeira página e aproveita os dados recebidos sem repetir a consulta inicial. Ao voltar ao modo local, consultas remotas pendentes são canceladas.

Para gerar o cenário de 100 mil registros:

```powershell
$env:GRID_ROWS=100000
npm run seed:grid-table-api
npm run serve:grid-table-api
```

### Performance

O teste automatizado cobre 10 mil linhas em memória e registra carga, sort, filtro, patch, referências preservadas e quantidade renderizada. Para o benchmark real em Chrome, mantenha API e demo em execução e rode:

```powershell
npm run benchmark:grid-table
```

Na validação com histórico persistente, 10 mil linhas tiveram carga em ~15,8 ms, sort em ~2,2 ms, filtro em ~8,2 ms e patch em ~4,7 ms, preservando as referências das 9.999 linhas não editadas. Com 100 mil registros no JSON Server e a demo em desenvolvimento, somente 20 linhas/280 células da tabela remota permaneceram no DOM; a tabela ficou interativa em ~757 ms e a edição com PATCH completo levou ~723 ms, incluindo o envio da atividade à API. A subtable carrega 10 linhas por página somente após a expansão. O histórico não interfere na busca pelos valores atuais das células. Os números variam por máquina e servem para comparação de regressão.

## Edição e atualização

### Tipos de edição

| `type` | Experiência | Uso principal |
| --- | --- | --- |
| `text` | Inline ou popup | Texto curto. Ative inline com `options.inline: true`. |
| `select` | Inline ou popup pesquisável | Valores pré-definidos, com `valueField`, `labelField`, lista local ou endpoint. |
| `status` | Popup de etiquetas | Seleção, busca, criação, gerenciamento e cores personalizadas. |
| `person` | Inline ou popup | Pessoas com avatar, nome, e-mail/função e confirmação. |
| `currency` | Popup compacto | Valor monetário normalizado e armazenado como número. |
| `date` | Calendário em popup | Data com formato de exibição/armazenamento configurável. |
| `textbox` | Popup multilinha | Observações e descrições longas. |
| `switcher` | Edição direta | Booleano Ativo/Inativo; aceita atualização em massa. |
| `comment` | Aside de comentários | Somente comentários. |
| `activities` / `activity` | Aside de atividades | Somente a linha do tempo. |
| `details` | Aside combinado | Comentários e atividades em abas. |
| `valueGetter` | Coluna calculada | Não é um `type`: calcula o valor bruto e reutiliza `currency`, `text`, `date` ou outro renderer. |
| template projetado | Livre | Renderização customizada com `nifty-grid-column`/`nifty-subgrid-column`. |

Exemplo com modos diferentes:

```typescript
const columns: IGridColumn[] = [
  {field: 'nome', columnDef: 'nome', text: 'Nome', type: 'text', editable: true,
   options: {inline: true}},
  {field: 'situacao', columnDef: 'situacao', text: 'Situação', type: 'status', editable: true,
   list: statusList, options: {canEditStatusList: true}},
  {field: 'responsavel', columnDef: 'responsavel', text: 'Responsável', type: 'person', editable: true,
   list: users, options: {valueField: 'id', labelField: 'name'}},
  {field: 'ativo', columnDef: 'ativo', text: 'Ativo', type: 'switcher', editable: true,
   bulkUpdate: true},
  {field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment'},
];
```

Interação padrão: duplo clique ou `Enter`/`F2` abre a edição; `Enter` confirma editores inline e `Escape` cancela. Editores popup ficam ancorados à célula de origem.

### Colunas calculadas

Use `valueGetter` quando uma coluna depender de outros campos. O resultado não é gravado na linha e a coluna é sempre somente leitura, mesmo se `editable: true` for informado. Ela é recalculada após edições imutáveis e participa da ordenação e busca no modo cliente.

```typescript
const columns: IGridColumn[] = [
  {field: 'valorParcela', columnDef: 'valorParcela', text: 'Parcela',
   type: 'currency', editable: true},
  {field: 'duracao', columnDef: 'duracao', text: 'Duração (meses)',
   type: 'text', editable: true, options: {inline: true}},
  {field: 'totalCurso', columnDef: 'totalCurso', text: 'Total do curso',
   type: 'currency', sort: true,
   valueGetter: row => Number(row.valorParcela ?? 0) * Number(row.duracao ?? 0)},
];
```

No modo servidor, `valueGetter` calcula apenas os registros carregados. Se o backend também ordenar essa coluna, informe `sortField` com o nome aceito pela API.

- A edição atualiza o estado interno de forma imutável e emite `itemChanged` (ou `statusChanged` para switches). O array recebido em `[data]` não é alterado: sincronize seus dados no componente hospedeiro se quiser manter as mudanças ao substituir esse input.
- O store NGRX Signal preserva a expansão durante edições e substituições de dados da API. Linhas alteradas permanecem identificadas por `data-edited="true"` (e visualmente com `show-edited-indicator`); a identidade pode vir da chave primária, `guid`, `id` ou da chave estável calculada pelo componente.
- Moeda é armazenada como número (`1234.56`); entradas brasileiras como `R$ 1.234,56` são normalizadas. Valores inalterados não geram eventos nem gravações.
- O popup de moeda é compacto (260 px), com entrada decimal sem máscara: `80` representa 80 reais, `80,15` representa 80 reais e 15 centavos. Entradas inválidas bloqueiam Salvar; campo vazio salva `null`.
- O seletor de etiquetas possui busca, barras coloridas, seleção marcada, expansão da lista e modo com padrões/números para não depender apenas da cor. A seta do popup e a borda da célula identificam a origem da edição; o nome da linha aparece no cabeçalho (customizável por `options.rowLabelField`). A seleção não exibe lápis: use “Criar nova etiqueta” ou “Gerenciar etiquetas” no rodapé. No gerenciamento, o lápis abre a edição individual de nome, valor e cor, com paleta padrão, seletor de cor personalizada e HEX editável. Cancelar/Salvar retorna ao gerenciamento quando a edição começou ali. Essas ações respeitam `options.canEditStatusList`. Alterações só são aplicadas ao catálogo após salvar; a exclusão exige confirmação.
- Células `status` editáveis exibem uma dobrinha animada no canto superior direito ao passar o mouse ou focar o conteúdo. Vinco, meio-tom e ponta são derivados da cor real de cada etiqueta (`style` ou classes `status-cell-*`), incluindo cores HEX personalizadas. Status somente leitura não exibem essa indicação de edição; com `prefers-reduced-motion`, a mudança ocorre sem animação.
- O editor de data abre um calendário inline compacto no mês da data armazenada, com ações Hoje, Limpar e Fechar. A seleção respeita `options.storageFormat` (padrão `DD/MM/YYYY`).
- Em colunas `switcher` com `bulkUpdate: true`, a ação do cabeçalho abre um menu com seleção explícita de **Ativo/Inativo** e permite aplicar às linhas visíveis ou solicitar a atualização de todos os registros no servidor. A ação não altera a ordenação da coluna.
- Para persistência remota, configure `[persist-config]` ou `[persist-cell]`. Sem configuração e sem endpoint, a edição é apenas local. O carregamento via `endpoint` aceita `{items, totalItems}` e caminhos customizados via `server-response-paths`.
- Gravações do mesmo grupo/célula são serializadas, com debounce. Uma resposta antiga não limpa o estado de uma edição mais recente. Falhas mantêm o valor otimista e o indicador de erro (não há rollback automático).
- Texto inline: duplo clique ou Enter/F2 na célula selecionada; Enter confirma, Escape cancela e sair do campo confirma. Tab mantém a navegação natural entre campos.
- O seletor popup de pessoa é compacto (320 px), com busca por nome/e-mail/função, avatar, lista rolável e confirmação; respeita `valueField`, `labelField`, `storeObject` e listas locais ou `endpoint` da coluna.

### Performance e armazenamento

As linhas não editadas preservam suas referências; paginar não refaz filtro/ordenação. A gravação e restauração automáticas na chave global `localStorage['grid-table-data']` foram removidas: misturavam dados entre instâncias e serializavam toda a tabela a cada edição. Se necessário, implemente armazenamento explicitamente no app, com uma chave por tabela. Dados antigos não são apagados automaticamente.

As barras de rolagem aparecem no hover/foco sem bloquear roda do mouse, teclado ou toque. Em dispositivos sem hover e em modo de alto contraste elas continuam visíveis.

A expansão de subtabelas usa botão nativo com `aria-expanded` e `aria-controls` (Enter/Espaço). Tab segue a ordem natural de foco; as setas continuam navegando entre células e Enter/F2 abrem a edição. A pesquisa reage ao evento `input`, incluindo colagem, e a sub-table possui rótulo acessível próprio.

### Cache e troca de autenticação

Catálogos nomeados são separados pelos headers resolvidos de cada requisição, mesmo quando usam o mesmo `cacheKey`. Quando a autenticação é acrescentada por um interceptor HTTP, o host deve chamar `clear()` em `GridCatalogService`, `GridColumnListCatalogService` e `GridStatusCatalogService`, além de recriar as tabelas ao trocar usuário/tenant. `clear()` cancela cargas pendentes e invalida o cache. Nenhum desses caches é um mecanismo de autorização.

A auditoria de desempenho, segurança e utilização está em [`AUDITORIA.md`](./AUDITORIA.md). Para repetir os testes focados no navegador, use `npm run test:grid-table:audit` no workspace.

## Testes

No workspace `COMPONENTS`:

```powershell
npx nx test grid-table
npx nx build grid-table
npx nx build grid-table-demo
```

Para validar no Chrome real, mantenha a demo em `4300` e a API em `3000`:

```powershell
npx nx serve grid-table-demo --port=4300
# Em outros terminais:
npm run serve:grid-table-api
npm run test:grid-table:layout
npm run test:grid-table:remote
npm run benchmark:grid-table
```

`test:grid-table:layout` verifica os seis estilos em 1440, 768 e 390 px, com escala de 125%, subtabelas abertas, alinhamento de colunas e preenchimento das etiquetas. `test:grid-table:remote` exercita a API real, os editores da tabela e da sub-table, seleção, paginação, busca, modos de integração, erros de leitura/gravação, preferências e CRUD. Os registros alterados pela validação remota são restaurados ao final. Relatórios e capturas ficam em `COMPONENTS/tmp/grid-table-validation`.

`GRID_DEMO_URL`, `CHROME_PATH` e `GRID_ARTIFACTS` permitem configurar URL, executável e pasta de resultados. Para uma base isolada, configure `GRID_DB_FILE` apontando para outro arquivo e use `npm run serve:grid-table-api`; `GRID_ROWS=100000` habilita o cenário de carga maior ao gerar uma nova base. `npm run test:grid-table:api` verifica concorrência e a restrição de acesso local.

Os testes Vitest/Angular (jsdom) cobrem dados locais, API HTTP simulada, troca de endpoint, moeda/status/switch, edição inline, seleção de pessoa, aside no body, erros e concorrência de persistência, subtabelas e preservação de referências com 10.000 linhas. Não substituem a validação visual em navegador nem um benchmark de rolagem.
