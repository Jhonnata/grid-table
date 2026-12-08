# grid-table-demo

Projeto de demonstração do [`@algures/grid-table`](https://www.npmjs.com/package/@algures/grid-table).

## Como rodar

```bash
npm install
npm run dev     # sobe API + app juntos

# ou separadamente:
npm run api     # API fake (json-server) em http://localhost:3000
npm start       # app em http://localhost:4200
```

As bibliotecas vêm do npm:

```bash
npm install @algures/grid-table @algures/components
```

## GitHub Pages

Publicado em https://jhonnata.github.io/grid-table/ pelo workflow `.github/workflows/pages.yml` a cada push na branch `grid-table-demo`.

No build de Pages (`npm run build:pages`) a API roda **dentro do navegador**: os dados vêm de `server/db.json` e as alterações ficam só em memória (somem ao recarregar). Para testar localmente: `npm run start:pages` e abra http://localhost:4200/grid-table/.
