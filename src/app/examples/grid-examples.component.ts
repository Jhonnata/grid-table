import {ChangeDetectionStrategy, Component, computed, signal} from '@angular/core';
import {
    GridTableAppearance,
    GridTableComponent,
    GridTheme,
    IGridColumn,
    IGridColumnResizePayload,
    IGridItemChangePayload,
    IGridRow,
    IGridStatusChangePayload,
} from '@algures/grid-table';
import {DEMO_COURSE_STATUS, DEMO_USERS} from '../mock-backend.interceptor';

const COURSES = ['ADS', 'Engenharia Civil', 'Administração', 'Direito', 'Pedagogia', 'Ciência da Computação', 'Enfermagem', 'Psicologia'];
const CAMPI = ['Chácara Santo Antônio', 'Paraíso', 'Alphaville', 'Tatuapé', 'Marquês'];
const STATUS = ['Ativo', 'Em revisão', 'Suspenso', 'Planejado'];

function makeRows(count: number, prefix: string): IGridRow[] {
    return Array.from({length: count}, (_, i) => ({
        id: `${prefix}-${i + 1}`,
        nome: `${COURSES[i % COURSES.length]} · ${String(i + 1).padStart(5, '0')}`,
        campus: CAMPI[i % CAMPI.length],
        situacao: STATUS[i % STATUS.length],
        status: ['ATIVO', 'EM_REVISAO', 'SUSPENSO', 'PLANEJADO'][i % 4],
        ownerId: DEMO_USERS[i % DEMO_USERS.length].id,
        alunos: 120 + ((i * 37) % 900),
        parcela: 480 + (i % 12) * 35,
        duracao: [24, 36, 48, 60][i % 4],
        desconto: [0, 5, 10, 15][i % 4],
        ativo: i % 3 !== 0,
        comments: [],
    }));
}

const update = (rows: IGridRow[], change: IGridItemChangePayload) =>
    rows.map(row => row.id === change.element.id ? {...row, [change.column.field]: change.newValue} : row);

type Example = 'brand' | 'combine' | 'header' | 'resize' | 'calculated' | 'bulk' | 'comments' | 'volume';

@Component({
    selector: 'grid-examples',
    standalone: true,
    imports: [GridTableComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="gx">
            <nav class="gx__nav" aria-label="Exemplos">
                @for (item of examples; track item.value) {
                    <button type="button" [class.is-active]="active() === item.value"
                            [attr.aria-pressed]="active() === item.value"
                            (click)="active.set(item.value)">
                        <strong>{{ item.label }}</strong>
                        <small>{{ item.description }}</small>
                    </button>
                }
            </nav>

            <section class="gx__body">
                @switch (active()) {
                    @case ('brand') {
                        <h3>Tema de marca configurável</h3>
                        <p>Com <code>theme="brand"</code>, a faixa lateral, o foco e a seleção usam os tokens
                            <code>--ngt-brand-primary</code> e <code>--ngt-brand-primary-subtle</code>.</p>
                        <div class="gx__controls">
                            <label>Cor principal <input type="color" [value]="brandColor()" (input)="brandColor.set(value($event))"></label>
                            <label>Cor suave <input type="color" [value]="brandSubtle()" (input)="brandSubtle.set(value($event))"></label>
                            @for (preset of brandPresets; track preset[0]) {
                                <button type="button" class="gx__swatch" [style.background]="preset[0]" [attr.aria-label]="'Usar ' + preset[0]"
                                        (click)="brandColor.set(preset[0]); brandSubtle.set(preset[1])"></button>
                            }
                        </div>
                        <pre class="gx__code">&lt;grid-table theme="brand"
  style="--ngt-brand-primary: {{ brandColor() }}; --ngt-brand-primary-subtle: {{ brandSubtle() }}" /&gt;</pre>
                        <grid-table theme="brand" [style.--ngt-brand-primary]="brandColor()" [style.--ngt-brand-primary-subtle]="brandSubtle()"
                                    [columns]="baseColumns" [data]="brandRows()" [per-page]="5"
                                    (itemChanged)="brandRows.set(update(brandRows(), $event))"/>
                    }

                    @case ('combine') {
                        <h3>Combinações livres</h3>
                        <p><code>appearance</code>, <code>density</code>, <code>header-style</code>, <code>striped-rows</code>
                            e <code>hover-rows</code> são independentes e podem ser misturados.</p>
                        <div class="gx__controls">
                            <label>appearance
                                <select (change)="combo.update(c => ({...c, appearance: value($event)}))">
                                    @for (a of appearances; track a) {<option [selected]="combo().appearance === a">{{ a }}</option>}
                                </select>
                            </label>
                            <label>density
                                <select (change)="combo.update(c => ({...c, density: value($event)}))">
                                    @for (d of densities; track d) {<option [selected]="combo().density === d">{{ d }}</option>}
                                </select>
                            </label>
                            <label>header-style
                                <select (change)="combo.update(c => ({...c, headerStyle: value($event)}))">
                                    @for (h of headerStyles; track h) {<option [selected]="combo().headerStyle === h">{{ h }}</option>}
                                </select>
                            </label>
                            <label>theme
                                <select (change)="combo.update(c => ({...c, theme: value($event)}))">
                                    @for (t of themes; track t) {<option [selected]="combo().theme === t">{{ t }}</option>}
                                </select>
                            </label>
                            <label><input type="checkbox" [checked]="combo().striped" (change)="combo.update(c => ({...c, striped: checked($event)}))"> striped-rows</label>
                            <label><input type="checkbox" [checked]="combo().hover" (change)="combo.update(c => ({...c, hover: checked($event)}))"> hover-rows</label>
                        </div>
                        <pre class="gx__code">{{ comboCode() }}</pre>
                        <grid-table [appearance]="combo().appearance" [density]="combo().density" [header-style]="combo().headerStyle"
                                    [theme]="combo().theme" [striped-rows]="combo().striped" [hover-rows]="combo().hover"
                                    [columns]="baseColumns" [data]="comboRows()" [per-page]="8"
                                    (itemChanged)="comboRows.set(update(comboRows(), $event))"/>
                    }

                    @case ('header') {
                        <h3>Cabeçalho explicativo, footer e toolbar enxuta</h3>
                        <p><code>headerDescription</code> adiciona um ícone com tooltip no cabeçalho. <code>copyright</code> aceita texto
                            ou signal. <code>[show-search]="false"</code> e <code>[show-reload]="false"</code> ocultam a toolbar.</p>
                        <div class="gx__controls">
                            <label>Texto do footer <input type="text" [value]="copyright()" (input)="copyright.set(value($event))"></label>
                            <label><input type="checkbox" [checked]="showSearch()" (change)="showSearch.set(checked($event))"> show-search</label>
                            <label><input type="checkbox" [checked]="showReload()" (change)="showReload.set(checked($event))"> show-reload</label>
                        </div>
                        <grid-table header-style="board" theme="primary" [copyright]="copyright()"
                                    [show-search]="showSearch()" [show-reload]="showReload()"
                                    [columns]="describedColumns" [data]="headerRows" [per-page]="5"/>
                    }

                    @case ('resize') {
                        <h3>Colunas redimensionáveis com limites</h3>
                        <p>Arraste a borda direita do cabeçalho, ou foque o separador com Tab e use ←/→ (Shift = 50 px).
                            "Curso" aceita de 160 a 420 px; "Ações" é fixa (<code>resizable: false</code>).</p>
                        <grid-table appearance="bordered" [columns]="resizeColumns" [data]="resizeRows" [per-page]="5"
                                    (columnResized)="onResized($event)"/>
                        <ul class="gx__log" aria-live="polite">
                            @for (entry of resizeLog(); track $index) {<li>{{ entry }}</li>} @empty {<li>Nenhuma coluna redimensionada ainda.</li>}
                        </ul>
                    }

                    @case ('calculated') {
                        <h3>Planilha com colunas calculadas</h3>
                        <p>Edite <strong>Parcela</strong>, <strong>Duração</strong> ou <strong>Desconto</strong>: "Bruto", "Desconto (R$)" e
                            "Líquido" usam <code>valueGetter</code>, são somente leitura e participam da ordenação.</p>
                        <grid-table appearance="grid" [columns]="calculatedColumns" [data]="calcRows()" [per-page]="6"
                                    (itemChanged)="calcRows.set(update(calcRows(), $event))"/>
                        <div class="gx__totals">
                            <span>Bruto total: <strong>{{ money(calcTotals().gross) }}</strong></span>
                            <span>Descontos: <strong>{{ money(calcTotals().discount) }}</strong></span>
                            <span>Líquido total: <strong>{{ money(calcTotals().net) }}</strong></span>
                        </div>
                    }

                    @case ('bulk') {
                        <h3>Switch com atualização em massa</h3>
                        <p>Use a ação no cabeçalho da coluna <strong>Ativo</strong> (<code>bulkUpdate: true</code>) para ligar ou desligar
                            todas as linhas visíveis. Cada mudança emite <code>(statusChanged)</code>.</p>
                        <div class="gx__totals">
                            <span>Ativos: <strong>{{ activeCount() }}</strong> de {{ bulkRows().length }}</span>
                            <span>Último evento: <strong>{{ lastStatus() || '—' }}</strong></span>
                        </div>
                        <grid-table appearance="clean" header-style="muted" [columns]="bulkColumns" [data]="bulkRows()" [per-page]="8"
                                    (statusChanged)="onStatus($event)"/>
                    }

                    @case ('comments') {
                        <h3>Comentários em um painel limitado</h3>
                        <p>Com <code>[comments-append-to]</code>, o painel de comentários e atividades abre dentro do container ao
                            lado, e não no <code>body</code>. Clique no ícone da coluna de comentários. Sem endpoint, tudo fica no
                            <code>localStorage</code>.</p>
                        <div class="gx__split">
                            <grid-table table-key="examples-comments" user-key="demo-user" [comments-append-to]="panel"
                                        [columns]="commentColumns" [data]="commentRows()" [per-page]="6"
                                        (itemChanged)="commentRows.set(update(commentRows(), $event))"/>
                            <div #panel class="gx__panel"><span>O painel abre aqui</span></div>
                        </div>
                    }

                    @case ('volume') {
                        <h3>Grande volume em memória</h3>
                        <p>Busca, ordenação e paginação no cliente. As linhas não editadas preservam a referência, então editar
                            uma célula não recria as demais.</p>
                        <div class="gx__controls">
                            @for (size of [1000, 10000, 50000]; track size) {
                                <button type="button" class="gx__button" [class.is-active]="volumeSize() === size" (click)="generate(size)">
                                    {{ size.toLocaleString('pt-BR') }} linhas
                                </button>
                            }
                            <span>Gerado em <strong>{{ volumeMs() }} ms</strong></span>
                        </div>
                        <grid-table appearance="small" [striped-rows]="true" [columns]="volumeColumns" [data]="volumeRows()"
                                    [per-page]="20" [show-per-page]="true" [per-page-options]="[20, 50, 100]"
                                    (itemChanged)="volumeRows.set(update(volumeRows(), $event))"/>
                    }
                }
            </section>
        </div>
    `,
    styles: [`
        .gx { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 16px; }
        .gx__nav { display: flex; flex-direction: column; gap: 4px; }
        .gx__nav button { display: flex; flex-direction: column; align-items: flex-start; padding: 7px 10px; border: 1px solid #dce1ea;
            border-radius: 6px; background: #fff; color: #454d60; font: inherit; text-align: left; cursor: pointer; }
        .gx__nav button:hover { border-color: #aeb8c7; }
        .gx__nav button.is-active { border-color: #003d82; background: #eef3fa; box-shadow: inset 3px 0 0 #003d82; }
        .gx__nav strong { font-size: 12px; }
        .gx__nav small { color: #7d8491; font-size: 10.5px; }
        .gx__body { min-width: 0; }
        .gx__body h3 { margin: 0 0 4px; font-size: 15px; }
        .gx__body > p { margin: 0 0 10px; color: #596173; font-size: 12px; }
        .gx__controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-bottom: 10px; font-size: 12px; color: #454d60; }
        .gx__controls label { display: inline-flex; align-items: center; gap: 6px; }
        .gx__controls select, .gx__controls input[type=text] { padding: 3px 6px; border: 1px solid #dce1ea; border-radius: 4px; font: inherit; }
        .gx__swatch { width: 20px; height: 20px; border: 2px solid #fff; border-radius: 50%; box-shadow: 0 0 0 1px #c3cad6; cursor: pointer; }
        .gx__button { padding: 4px 10px; border: 1px solid #dce1ea; border-radius: 999px; background: #fff; font: inherit; cursor: pointer; }
        .gx__button.is-active { border-color: #003d82; background: #003d82; color: #fff; }
        .gx__code { margin: 0 0 10px; padding: 8px 10px; overflow-x: auto; border-radius: 6px; background: #1f2533; color: #e6e9f0; font-size: 11.5px; white-space: pre-wrap; }
        .gx__log { margin: 10px 0 0; padding: 8px 10px 8px 26px; border: 1px dashed #dce1ea; border-radius: 6px; color: #596173; font-size: 11.5px; }
        .gx__totals { display: flex; flex-wrap: wrap; gap: 16px; margin: 10px 0; color: #454d60; font-size: 12px; }
        .gx__split { display: grid; grid-template-columns: minmax(0, 1fr) 480px; gap: 12px; }
        .gx__panel { position: relative; display: flex; align-items: center; justify-content: center; height: 560px; overflow: hidden; transform: translateZ(0);
            border: 1px dashed #c3cad6; border-radius: 8px; background: #fafbfc; color: #9aa2b1; font-size: 12px; }
        @media (max-width: 900px) { .gx, .gx__split { grid-template-columns: 1fr; } .gx__nav { flex-direction: row; flex-wrap: wrap; } }
    `],
})
export class GridExamplesComponent {
    protected readonly update = update;
    readonly active = signal<Example>('brand');
    readonly examples: ReadonlyArray<{ value: Example; label: string; description: string }> = [
        {value: 'brand', label: 'Tema de marca', description: 'Tokens de cor do projeto'},
        {value: 'combine', label: 'Combinações livres', description: 'Aparência × densidade × header'},
        {value: 'header', label: 'Cabeçalho e footer', description: 'Tooltip, copyright e toolbar'},
        {value: 'resize', label: 'Redimensionar colunas', description: 'minWidth, maxWidth e evento'},
        {value: 'calculated', label: 'Colunas calculadas', description: 'valueGetter estilo planilha'},
        {value: 'bulk', label: 'Switch em massa', description: 'bulkUpdate e statusChanged'},
        {value: 'comments', label: 'Comentários no container', description: 'comments-append-to'},
        {value: 'volume', label: 'Grande volume', description: 'Até 50 mil linhas'},
    ];

    readonly baseColumns: IGridColumn[] = [
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', editable: true, sort: true, width: '34%', options: {inline: true}},
        {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text', sort: true, width: '24%'},
        {field: 'ownerId', columnDef: 'owner', text: 'Responsável', type: 'person', editable: true, width: '22%',
            list: DEMO_USERS, options: {valueField: 'id', labelField: 'name'}},
        {field: 'alunos', columnDef: 'alunos', text: 'Alunos', type: 'text', sort: true, align: 'right', width: '10%'},
        {field: 'ativo', columnDef: 'ativo', text: 'Ativo', type: 'switcher', editable: true, width: '10%'},
    ];

    // Tema de marca
    readonly brandPresets = [['#4263eb', '#edf2ff'], ['#0ca678', '#e6fcf5'], ['#e8590c', '#fff4e6'], ['#ae3ec9', '#f8f0fc']] as const;
    readonly brandColor = signal('#4263eb');
    readonly brandSubtle = signal('#edf2ff');
    readonly brandRows = signal(makeRows(12, 'brand'));

    // Combinações
    readonly appearances: GridTableAppearance[] = ['grid', 'clean', 'basic', 'striped', 'hover', 'small', 'borderless', 'bordered'];
    readonly densities = ['compact', 'default', 'comfortable'] as const;
    readonly headerStyles = ['default', 'muted', 'board'] as const;
    readonly themes: GridTheme[] = ['gray', 'brand', 'primary', 'success', 'mint', 'teal', 'purple', 'orange', 'danger', 'navy-blue'];
    readonly combo = signal({
        appearance: 'bordered' as GridTableAppearance,
        density: 'default' as 'compact' | 'default' | 'comfortable',
        headerStyle: 'default' as 'default' | 'muted' | 'board',
        theme: 'gray' as GridTheme,
        striped: true,
        hover: true,
    });
    readonly comboCode = computed(() => {
        const c = this.combo();
        return `<grid-table appearance="${c.appearance}" density="${c.density}" header-style="${c.headerStyle}" theme="${c.theme}"\n            [striped-rows]="${c.striped}" [hover-rows]="${c.hover}" />`;
    });
    readonly comboRows = signal(makeRows(24, 'combo'));

    // Cabeçalho e footer
    readonly copyright = signal(`Copyright © ${new Date().getFullYear()} Algures`);
    readonly showSearch = signal(false);
    readonly showReload = signal(false);
    readonly describedColumns: IGridColumn[] = [
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', width: '34%', headerDescription: 'Nome comercial e código do curso.'},
        {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text', width: '22%', headerDescription: 'Unidade onde o curso é ofertado.'},
        {field: 'status', columnDef: 'status', text: 'Situação', type: 'status', editable: true, width: '18%',
            list: DEMO_COURSE_STATUS, options: {statusStorageKey: 'value'}, headerDescription: 'Etapa atual do processo de oferta.'},
        {field: 'alunos', columnDef: 'alunos', text: 'Alunos', type: 'text', align: 'right', width: '12%', headerDescription: 'Matrículas confirmadas no semestre.'},
        {field: 'parcela', columnDef: 'parcela', text: 'Parcela', type: 'currency', width: '14%', headerDescription: 'Mensalidade sem descontos.'},
    ];
    readonly headerRows = makeRows(10, 'header');

    // Redimensionar
    readonly resizeColumns: IGridColumn[] = [
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', width: '260px', minWidth: 160, maxWidth: 420},
        {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text', minWidth: 120},
        {field: 'situacao', columnDef: 'situacao', text: 'Situação', type: 'text', minWidth: 90, maxWidth: 200},
        {field: 'alunos', columnDef: 'alunos', text: 'Alunos', type: 'text', align: 'right'},
        {field: 'id', columnDef: 'acoes', text: 'Ações', type: 'text', width: '90px', resizable: false},
    ];
    readonly resizeRows = makeRows(10, 'resize');
    readonly resizeLog = signal<string[]>([]);

    // Calculadas
    readonly calculatedColumns: IGridColumn[] = [
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', width: '28%', sort: true},
        {field: 'parcela', columnDef: 'parcela', text: 'Parcela', type: 'currency', editable: true, sort: true, width: '12%'},
        {field: 'duracao', columnDef: 'duracao', text: 'Duração (meses)', type: 'text', editable: true, align: 'right', width: '12%', options: {inline: true}},
        {field: 'desconto', columnDef: 'desconto', text: 'Desconto (%)', type: 'text', editable: true, align: 'right', width: '12%', options: {inline: true}},
        {field: 'bruto', columnDef: 'bruto', text: 'Bruto', type: 'currency', sort: true, width: '12%', valueGetter: row => this.gross(row)},
        {field: 'valorDesconto', columnDef: 'valorDesconto', text: 'Desconto (R$)', type: 'currency', sort: true, width: '12%',
            valueGetter: row => this.gross(row) * this.rate(row)},
        {field: 'liquido', columnDef: 'liquido', text: 'Líquido', type: 'currency', sort: true, width: '12%',
            valueGetter: row => this.gross(row) * (1 - this.rate(row))},
    ];
    readonly calcRows = signal(makeRows(12, 'calc'));
    readonly calcTotals = computed(() => this.calcRows().reduce((acc, row) => {
        const gross = this.gross(row);
        const discount = gross * this.rate(row);
        return {gross: acc.gross + gross, discount: acc.discount + discount, net: acc.net + gross - discount};
    }, {gross: 0, discount: 0, net: 0}));

    // Switch em massa
    readonly bulkColumns: IGridColumn[] = [
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', width: '40%'},
        {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text', width: '30%'},
        {field: 'ativo', columnDef: 'ativo', text: 'Ativo', type: 'switcher', editable: true, bulkUpdate: true, width: '30%'},
    ];
    readonly bulkRows = signal(makeRows(20, 'bulk'));
    readonly activeCount = computed(() => this.bulkRows().filter(row => row['ativo']).length);
    readonly lastStatus = signal('');

    // Comentários
    readonly commentColumns: IGridColumn[] = [
        {field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment', width: '60px'},
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', editable: true, options: {inline: true}},
        {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text'},
    ];
    readonly commentRows = signal(makeRows(8, 'comment'));

    // Grande volume
    readonly volumeColumns: IGridColumn[] = [
        {field: 'nome', columnDef: 'nome', text: 'Curso', type: 'text', editable: true, sort: true, width: '32%', options: {inline: true}},
        {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text', sort: true, width: '22%'},
        {field: 'situacao', columnDef: 'situacao', text: 'Situação', type: 'text', sort: true, width: '16%'},
        {field: 'alunos', columnDef: 'alunos', text: 'Alunos', type: 'text', sort: true, align: 'right', width: '12%'},
        {field: 'parcela', columnDef: 'parcela', text: 'Parcela', type: 'currency', editable: true, sort: true, width: '18%'},
    ];
    readonly volumeSize = signal(10000);
    readonly volumeRows = signal<IGridRow[]>([]);
    readonly volumeMs = signal(0);

    constructor() {
        this.generate(10000);
    }

    generate(size: number): void {
        const start = performance.now();
        const rows = makeRows(size, `vol${size}`);
        this.volumeMs.set(Math.round((performance.now() - start) * 10) / 10);
        this.volumeSize.set(size);
        this.volumeRows.set(rows);
    }

    onResized(event: IGridColumnResizePayload): void {
        this.resizeLog.update(log => [`${new Date().toLocaleTimeString('pt-BR')} · ${event.column.text}: ${Math.round(event.width)} px`, ...log].slice(0, 5));
    }

    onStatus(event: IGridStatusChangePayload): void {
        this.bulkRows.update(rows => rows.map(row => row.id === event.element.id ? {...row, [event.column.field]: event.newStatus} : row));
        this.lastStatus.set(`${event.element['nome']} → ${event.newStatus ? 'Ativo' : 'Inativo'}${event.scope ? ` (${event.scope})` : ''}`);
    }

    money(value: number): string {
        return value.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
    }

    value(event: Event): any {
        return (event.target as HTMLInputElement).value;
    }

    checked(event: Event): boolean {
        return (event.target as HTMLInputElement).checked;
    }

    private gross(row: IGridRow): number {
        return Number(row['parcela'] ?? 0) * Number(row['duracao'] ?? 0);
    }

    private rate(row: IGridRow): number {
        const value = Number(String(row['desconto'] ?? 0).replace('%', '').replace(',', '.')) / 100;
        return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
    }
}
