import {CommonModule} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {Component, computed, inject, signal, viewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatTooltip} from '@angular/material/tooltip';
import {jsonServerEnabled} from './demo-api';
import {GridExamplesComponent} from './examples/grid-examples.component';
import {PricingDemoComponent} from './pricing/pricing-demo.component';
import {
    GridPersistConfig,
    GridDataAdapter,
    GridRemoteConfig,
    GridRowDetailsConfig,
    GridDetailScope,
    GridQuery,
    GridRestDataAdapter,
    GridTableComponent,
    GridTableAppearance,
    GridTheme,
    IGridColumn,
    IGridContextMenu,
    IGridItemChangePayload,
    IGridRow,
    IGridSubSelectionPayload,
    IGridStatusChangePayload,
    NGridColumn,
    NSubgridColumn,
} from '@algures/grid-table';
import {
    DEMO_CAMPI,
    DEMO_CLASS_STATUS,
    DEMO_COURSE_STATUS,
    DEMO_MODALIDADES,
    DEMO_TURNOS,
    DEMO_USERS,
} from './mock-backend.interceptor';

interface EditLogEntry {
    id: number;
    time: string;
    target: 'Curso (Principal)' | 'Turma (Sub-table)' | 'Ação / Contexto';
    rowLabel: string;
    columnText: string;
    field: string;
    value: string;
}

type DemoTableStyle = 'grid' | 'board' | 'clean' | 'striped' | 'compact' | 'comfortable'
    | 'static-basic' | 'static-striped' | 'static-hover' | 'static-small' | 'static-borderless' | 'static-bordered';
type DemoDataMode = 'local' | 'rest' | 'custom' | 'definition' | 'bootstrap';

const TURMA_STATUS_VALUES = ['ATIVA', 'EM_REVISAO', 'CONFIRMADA', 'CANCELADA'] as const;
const TURMA_SALAS = [
    'Lab 1 - Bloco A',
    'Lab 3 - Bloco B',
    'Sala 204 - Bloco C',
    'Auditório Principal',
    'Cluster GPU - 3º Andar',
    'Polo Digital Sul',
    'Estúdio Híbrido 02',
    '',
];

function buildLargeTurmasList(courseId: string, courseCode: string, count = 100): IGridRow[] {
    const result: IGridRow[] = [];
    for (let i = 1; i <= count; i++) {
        const codeNum = String(i).padStart(3, '0');
        const semestre = ((i - 1) % 8) + 1;
        const turno = DEMO_TURNOS[(i - 1) % DEMO_TURNOS.length].text;
        const prof = DEMO_USERS[(i - 1) % DEMO_USERS.length].name;
        const situacao = TURMA_STATUS_VALUES[(i - 1) % TURMA_STATUS_VALUES.length];
        const day = String(((i - 1) % 25) + 1).padStart(2, '0');
        const month = String(((i - 1) % 3) + 2).padStart(2, '0');
        const vagas = 40 + ((i * 5) % 45);
        const alunos = Math.min(vagas, 18 + ((i * 7) % 42));
        const custo = 8500 + ((i * 350) % 18000);
        const sala = TURMA_SALAS[(i - 1) % TURMA_SALAS.length];

        result.push({
            id: `t-${courseId}-${codeNum}`,
            turma: `${courseCode} - ${semestre}º Sem · Turma ${codeNum}`,
            professor: prof,
            turno,
            dataInicio: `${day}/${month}/2026`,
            custoTurma: custo,
            alunos,
            vagas,
            situacaoTurma: situacao,
            observacaoTurma: sala,
            confirmada: situacao === 'ATIVA' || situacao === 'CONFIRMADA',
            comments: i % 4 === 0 ? [{
                id: `comment-${courseId}-${codeNum}`,
                author: 'Coordenação',
                text: 'Turma revisada.',
                createdAt: 'Hoje'
            }] : [],
        });
    }
    return result;
}

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        GridTableComponent,
        NGridColumn,
        NSubgridColumn,
        MatTooltip,
        PricingDemoComponent,
        GridExamplesComponent,
    ],
    template: `
        <div id="root" class="root tm--expanded-hd">
            <section id="content" class="content">
                <div class="content__header content__boxed mb-2 overlapping">
                    <div class="content__wrap">
                        <div class="d-md-flex align-items-center justify-content-between gap-3">
                            <div class="me-auto">
                                <nav aria-label="breadcrumb">
                                    <ol class="breadcrumb mb-1">
                                        <li class="breadcrumb-item"><a href="javascript:void(0)">Home</a></li>
                                        <li class="breadcrumb-item"><a href="javascript:void(0)">Administrar
                                            Processo</a></li>
                                        <li class="breadcrumb-item active" aria-current="page">Cursos &amp; Turmas</li>
                                    </ol>
                                </nav>
                                <h1 class="page-title mb-0 mt-1">Gerenciar Cursos (Edição Completa + Sub-tables)</h1>
                                <p class="text-white-50 mb-0 mt-1 fs-6">
                                    Clique na seta <strong>&#9656;</strong> da primeira coluna para expandir as <strong>Turmas
                                    do Semestre (Sub-table)</strong>.
                                    Dê <strong>duplo clique</strong> (ou pressione <kbd>Enter</kbd> / <kbd>F2</kbd>) nas
                                    células para editar todos os tipos de colunas.
                                </p>
                            </div>
                            <div class="d-flex flex-wrap align-items-center gap-2">
                                <a class="btn btn-light btn-sm" href="#pricing-demo">Configuração de valores ↗</a>
                                <button class="btn btn-light btn-sm hstack gap-2" type="button" (click)="expandAll()">
                                    <i class="pli-arrow-down-2"></i>
                                    <span>Expandir Todas Sub-tables</span>
                                </button>
                                <button class="btn btn-outline-light btn-sm hstack gap-2" type="button"
                                        (click)="collapseAll()">
                                    <i class="pli-arrow-up-2"></i>
                                    <span>Recolher Todas</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="content__boxed">
                    <div class="content__wrap">
                        <nav class="demo-table-header" aria-label="Tipo da tabela">
                            <span class="demo-table-header__label">Tipo da tabela</span>
                            <div class="demo-table-header__options" role="group" aria-label="Tipo da tabela principal">
                                @for (option of tableStyleOptions; track option.value) {
                                    <button type="button" [class.is-active]="demoTableStyle() === option.value"
                                            [attr.aria-pressed]="demoTableStyle() === option.value"
                                            [attr.title]="option.description"
                                            (click)="demoTableStyle.set(option.value)">{{ option.label }}</button>
                                }
                            </div>
                            <code class="demo-table-header__code">appearance="{{ demoAppearance() }}"</code>
                        </nav>

                        <section class="card demo-guide mb-3" aria-labelledby="editing-guide-title">
                            <div class="demo-guide__header">
                                <div>
                                    <span class="demo-guide__eyebrow">Configuração interativa</span>
                                    <h2 id="editing-guide-title">Aparência e tipos de edição</h2>
                                    <p>Troque a cor e o estilo da tabela. Depois, use duplo clique ou
                                        <kbd>Enter</kbd>/<kbd>F2</kbd> para testar os editores.</p>
                                </div>
                                <div class="demo-guide__meta">
                                    <a class="demo-guide__cdn"
                                       href="https://cdn.unip.br/sistemas/v1/Styleguide.html#item-tabelas"
                                       target="_blank" rel="noopener noreferrer">Referência: UNIP CDN v1.1</a>
                                    <span class="demo-guide__selection">Turmas selecionadas: <strong>{{ selectedSubIds().size }}</strong></span>
                                </div>
                            </div>

                            <div class="demo-configurator">
                                <fieldset class="demo-configurator__group">
                                    <legend>Cor de destaque</legend>
                                    <div class="demo-theme-options">
                                        @for (option of themeOptions; track option.value) {
                                            <button type="button" class="demo-theme-option"
                                                    [class.is-active]="demoTheme() === option.value"
                                                    [attr.aria-pressed]="demoTheme() === option.value"
                                                    [attr.title]="option.label"
                                                    (click)="demoTheme.set(option.value)">
                                                <span class="demo-theme-option__swatch"
                                                      [style.background]="option.color" aria-hidden="true"></span>
                                                <span>{{ option.label }}</span>
                                            </button>
                                        }
                                    </div>
                                </fieldset>

                                <fieldset class="demo-configurator__group">
                                    <legend>Tipo da tabela</legend>
                                    <div class="demo-table-style-options">
                                        @for (option of tableStyleOptions; track option.value) {
                                            <button type="button" [class.is-active]="demoTableStyle() === option.value"
                                                    [attr.aria-pressed]="demoTableStyle() === option.value"
                                                    (click)="demoTableStyle.set(option.value)">
                                                <strong>{{ option.label }}</strong>
                                                <small>{{ option.description }}</small>
                                            </button>
                                        }
                                    </div>
                                </fieldset>
                                <fieldset class="demo-configurator__group demo-configurator__group--utilities">
                                    <legend>Colunas opcionais da subtable</legend>
                                    <div class="demo-utility-options">
                                        <label><input type="checkbox" [checked]="showSubSelection()"
                                                      (change)="setSubSelectionVisible($event)"/> Seleção por
                                            checkbox</label>
                                        <label><input type="checkbox" [checked]="showSubComments()"
                                                      (change)="showSubComments.set($any($event.target).checked)"/>
                                            Comentários</label>
                                    </div>
                                </fieldset>
                            </div>

                            <div class="demo-editing-help">
                                <div class="demo-editing-help__intro">
                                    <h3>Guia dos editores</h3>
                                    <p><strong>Inline</strong> edita dentro da célula; <strong>Popup</strong> abre um
                                        painel ancorado; <strong>Aside</strong> abre os detalhes à direita.</p>
                                </div>
                                <div class="demo-editor-grid">
                                    @for (editor of editorTypeDocs; track editor.type) {
                                        <article class="demo-editor-card">
                                            <div class="demo-editor-card__title">
                                                <code>{{ editor.type }}</code>
                                                <span>{{ editor.mode }}</span>
                                            </div>
                                            <strong>{{ editor.title }}</strong>
                                            <p>{{ editor.description }}</p>
                                        </article>
                                    }
                                </div>
                            </div>
                        </section>

                        <!-- Card principal com o nifty-grid-table -->
                        <div class="card mb-3">
                            <div class="card-body">
                                <grid-table
                                        #mainGrid
                                        table-key="demo-courses" user-key="demo-user" [row-details]="apiRowDetails"
                                        [theme]="demoTheme()"
                                        [appearance]="demoAppearance()"
                                        [header-style]="demoHeaderStyle()"
                                        [row-accent]="demoRowAccent()"
                                        [density]="demoDensity()"
                                        [striped-rows]="demoStripedRows()"
                                        [subtable-connectors]="demoSubtableConnectors()"
                                        [sub-row-selection]="showSubSelection()"
                                        [comment-sub-item]="showSubComments()"
                                        [show-footer]="demoAppearance() !== 'clean'"
                                        [resizable-columns]="true"
                                        [per-page]="10"
                                        [per-page-sub-item]="subPerPage()"
                                        [per-page-options]="[5, 10, 20, 50, 100]"
                                        [show-per-page]="true"
                                        [has-sub-items]="true"
                                        sub-item-field="turmas"
                                        [columns]="columns"
                                        [sub-columns]="subColumns"
                                        [data]="rows"
                                        [persist-config]="persistConfig"
                                        [sub-persist-config]="subPersistConfig"
                                        [persist-debounce-ms]="250"
                                        [sub-persist-debounce-ms]="250"
                                        [context-menu]="contextMenuItems"
                                        [sub-context-menu]="subContextMenuItems"
                                        [sub-toolbar-left-template]="subToolbarLeft"
                                        [sub-toolbar-right-template]="subToolbarRight"
                                        (itemChanged)="onMainItemChanged($event)"
                                        (subSelectionChanged)="onSubSelectionChanged($event)"
                                        (statusChanged)="onMainStatusChanged($event)">

                                    <!-- Toolbar esquerda principal -->
                                    <div class="d-flex flex-wrap align-items-center gap-2" toolbar-left>
                                        <button class="btn btn-outline-light text-nowrap hstack gap-2" type="button"
                                                (click)="addCourse()">
                                            <i class="pli-add fs-5 text-success"></i>
                                            <span class="vr"></span>
                                            <span>Novo Curso</span>
                                        </button>
                                        <button class="btn btn-outline-light text-nowrap hstack gap-2" type="button"
                                                (click)="toggleFirstSubTable()">
                                            <i class="pli-bulleted-list fs-5 text-info"></i>
                                            <span class="vr"></span>
                                            <span>Alternar 1ª Sub-table</span>
                                        </button>
                                    </div>

                                    <!-- Template customizado para a coluna Curso (padrão original com seta nativa, badges e hover Abrir) -->
                                    <nifty-grid-column column="course">
                                        <ng-template let-item let-column="column">
                                            <div class="nifty-flex-cell-inner-npad">
                                                <div class="nifty-flex-cell-inner-space-between">
                                                    <div class="nifty-flex-inner-text mx-2">
                                                        <div class="text-overflow text-main"
                                                             [matTooltip]="item.nome + ' (duplo clique para editar)'"
                                                             matTooltipShowDelay="1000"
                                                             [class.pad-rgt]="item.turmas?.length > 0"
                                                             [class.pad-all]="!item.turmas?.length">
                                                            {{ item.nome }}
                                                        </div>

                                                        @if (item.turmas?.length > 0) {
                                                            <div class="mx-2 cursor-pointer add-tooltip"
                                                                 matTooltip="Quantidade de turmas."
                                                                 matTooltipShowDelay="1000"
                                                                 (click)="$event.stopPropagation(); toggleRowSubTable(item)">
                                <span class="badge bg-secondary rounded">
                                  {{ item.turmas.length }}
                                </span>
                                                            </div>
                                                        }
                                                        @if (item.area) {
                                                            <span class="mx-2 badge bg-secondary rounded"
                                                                  matTooltip="Área"
                                                                  matTooltipShowDelay="1000">
                                <span class="label label-default">{{ item.area }}</span>
                              </span>
                                                        }
                                                    </div>
                                                    <div class="nifty-flex-open"
                                                         (click)="$event.stopPropagation(); toggleRowSubTable(item)">
                                                        <div class="nifty-flex-open-content-wrapper">
                                                            <div class="psi-fit-to nfo-icon"></div>
                                                            <span class="nifty-flex-title">Abrir</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </ng-template>
                                    </nifty-grid-column>

                                    <!-- Template customizado para coluna de Ações da linha principal (como na imagem 1) -->
                                    <nifty-grid-column column="actions">
                                        <ng-template let-item>
                                            <div class="d-flex align-items-center justify-content-center gap-1 w-100"
                                                 (click)="$event.stopPropagation()">
                                                <button class="btn btn-icon btn-xs btn-hover-primary"
                                                        type="button"
                                                        matTooltip="Expandir / Recolher Turmas"
                                                        (click)="toggleRowSubTable(item)">
                                                    <i class="pli-pen-5 fs-5"></i>
                                                </button>
                                                <button class="btn btn-icon btn-xs btn-hover-info"
                                                        type="button"
                                                        matTooltip="Adicionar turma neste curso"
                                                        (click)="addTurmaToCourse(item)">
                                                    <i class="pli-add fs-5"></i>
                                                </button>
                                            </div>
                                        </ng-template>
                                    </nifty-grid-column>

                                    <!-- ================= SUB-TABLE TEMPLATES ================= -->
                                    <ng-template #subToolbarLeft let-element="element">
                                        <div class="d-flex flex-wrap align-items-center gap-2">
                      <span class="fw-semibold text-secondary small">
                        Turmas do semestre ({{ element?.nome }}) · <strong>{{ element?.turmas?.length ?? 0 }}
                          itens</strong>
                      </span>
                                            <button class="btn btn-outline-light btn-sm text-nowrap hstack gap-1"
                                                    type="button"
                                                    (click)="addTurmaToCourse(element)">
                                                <i class="pli-add text-success"></i>
                                                <span>Nova Turma</span>
                                            </button>
                                            <button class="btn btn-outline-light btn-sm text-nowrap hstack gap-1"
                                                    type="button"
                                                    (click)="confirmAllClasses(element)">
                                                <i class="pli-check-2 text-primary"></i>
                                                <span>Confirmar Todas</span>
                                            </button>
                                            <div class="btn-group btn-group-sm ms-1" role="group"
                                                 aria-label="Itens por página na sub-table">
                                                @for (size of [10, 20, 50, 100]; track size) {
                                                    <button type="button"
                                                            class="btn"
                                                            [class.btn-primary]="subPerPage() === size"
                                                            [class.btn-outline-light]="subPerPage() !== size"
                                                            (click)="setSubPerPage(size)">
                                                        {{ size }}/pág
                                                    </button>
                                                }
                                            </div>
                                        </div>
                                    </ng-template>

                                    <ng-template #subToolbarRight let-element="element">
                    <span class="badge bg-light text-dark border me-1">
                      {{ element?.turmas?.length ?? 0 }} turmas · Total de alunos: {{ getCourseTotalStudents(element) }}
                    </span>
                                    </ng-template>

                                    <!-- Coluna de métricas/informações na sub-table -->
                                    <nifty-subgrid-column column="metricas">
                                        <ng-template let-subItem>
                                            <div class="nifty-flex-cell-inner d-flex align-items-center gap-1">
                        <span class="badge bg-teal text-white"
                              matTooltip="Alunos matriculados">
                          <i class="pli-university me-1"></i>{{ subItem.alunos ?? 0 }}
                        </span>
                                                <span class="badge bg-info text-white"
                                                      matTooltip="Vagas totais">
                          {{ subItem.vagas ?? 60 }} vagas
                        </span>
                                            </div>
                                        </ng-template>
                                    </nifty-subgrid-column>

                                    <!-- Coluna de ações na sub-table -->
                                    <nifty-subgrid-column column="subActions">
                                        <ng-template let-subItem let-parent="parent">
                                            <div class="d-flex align-items-center justify-content-center gap-1 w-100"
                                                 (click)="$event.stopPropagation()">
                                                <button class="btn btn-icon btn-xs btn-hover-danger"
                                                        type="button"
                                                        matTooltip="Remover turma"
                                                        (click)="removeTurmaFromCourse(parent, subItem)">
                                                    <i class="pli-recycling fs-5 text-danger"></i>
                                                </button>
                                            </div>
                                        </ng-template>
                                    </nifty-subgrid-column>

                                </grid-table>
                            </div>
                        </div>

                        <div class="card mb-3 appearance-tabs">
                            <div class="card-body">
                                <h2 class="h5">Tipos de tabela</h2>
                                <p class="text-muted small">Todas as variantes de <code>appearance</code> com os mesmos
                                    dados. Use as setas do teclado para trocar de aba.</p>
                                <div class="appearance-tabs__list" role="tablist" aria-label="Tipos de tabela"
                                     (keydown)="onAppearanceTabKeydown($event)">
                                    @for (tab of appearanceTabs; track tab.value) {
                                        <button type="button" role="tab" [attr.data-tab]="tab.value"
                                                [id]="'appearance-tab-' + tab.value"
                                                [attr.aria-selected]="activeAppearanceTab() === tab.value"
                                                [attr.aria-controls]="'appearance-panel'"
                                                [attr.tabindex]="activeAppearanceTab() === tab.value ? 0 : -1"
                                                [class.is-active]="activeAppearanceTab() === tab.value"
                                                (click)="activeAppearanceTab.set(tab.value)">{{ tab.label }}</button>
                                    }
                                </div>
                                <div class="appearance-tabs__panel" id="appearance-panel" role="tabpanel"
                                     [attr.aria-labelledby]="'appearance-tab-' + activeAppearanceTab()">
                                    @if (activeAppearanceTab() === 'examples') {
                                        <grid-examples/>
                                    } @else {
                                    <p class="appearance-tabs__description">
                                        <code>&lt;grid-table appearance="{{ activeAppearanceTab() }}"&gt;</code>
                                        {{ activeAppearanceTabInfo().description }}
                                    </p>
                                    @for (tab of [activeAppearance()]; track tab) {
                                        <grid-table [attr.data-demo]="'appearance-' + tab"
                                                    [appearance]="tab" [theme]="demoTheme()" [show-footer]="false"
                                                    [columns]="appearanceTabColumns" [data]="appearanceTabRows()"
                                                    [per-page]="10"
                                                    (itemChanged)="onAppearanceTabChanged($event)"/>
                                    }
                                    }
                                </div>
                            </div>
                        </div>

                        <div class="card mb-3 data-source-demo">
                            <div class="card-body">
                                <div class="data-source-demo__header">
                                    <div>
                                        <h2 class="h5">Fontes de dados</h2>
                                        <p class="text-muted small">Compare dados locais, endpoint REST, DataSource
                                            customizado, schema e bootstrap usando a mesma tabela.</p>
                                    </div>
                                    @if (!jsonServerEnabled) {
                                        <span class="data-source-demo__warning">Para os modos API, inicie o JSON Server e abra com <code>?api=json-server</code>.</span>
                                    }
                                </div>
                                <div class="data-source-demo__options" role="group"
                                     aria-label="Fonte de dados da tabela">
                                    @for (option of dataSourceOptions; track option.value) {
                                        <button type="button" [class.is-active]="dataMode() === option.value"
                                                [disabled]="option.remote && !jsonServerEnabled"
                                                [attr.aria-pressed]="dataMode() === option.value"
                                                (click)="dataMode.set(option.value)">
                                            <strong>{{ option.label }}</strong>
                                            <small>{{ option.description }}</small>
                                        </button>
                                    }
                                </div>
                                <div class="data-source-demo__code"><code>{{ activeDataSourceExample() }}</code></div>
                                <grid-table #remoteGrid data-demo="remote"
                                            [row-details]="apiRowDetails"
                                            [settings-overrides]="remoteDemoSettings()"
                                            [has-sub-items]="true" sub-item-field="classes"
                                            [sub-columns]="dataSourceSubColumns()" [sub-remote]="dataSourceSubRemote()"
                                            [sub-row-selection]="showSubSelection()"
                                            [comment-sub-item]="showSubComments()"
                                            [per-page-sub-item]="10"
                                            [columns]="dataSourceColumns()"
                                            [data]="dataSourceRows()"
                                            [remote]="dataSourceRemote()"
                                            [data-source]="dataSourceAdapter()"
                                            [catalogs]="dataSourceCatalogs()"
                                            [definition-endpoint]="dataSourceDefinitionEndpoint()"
                                            [bootstrap-endpoint]="dataSourceBootstrapEndpoint()"
                                            [preferences-endpoint]="dataSourcePreferencesEndpoint()"
                                            [table-key]="dataMode() === 'local' ? '' : 'courses'"
                                            user-key="demo-user"
                                            [show-per-page]="true" [per-page]="20"
                                            [per-page-options]="[10, 20, 50, 100]">
                                    <div toolbar-left>
                                        @if (dataMode() !== 'local') {
                                            <button type="button" class="btn btn-outline-light"
                                                    (click)="createRemoteCourse()">+ Criar via API
                                            </button>
                                        }
                                    </div>
                                    <nifty-grid-column column="actions">
                                        <ng-template let-item>
                                            @if (dataMode() !== 'local') {
                                                <button type="button" class="btn btn-xs"
                                                        aria-label="Excluir curso via API"
                                                        (click)="$event.stopPropagation(); deleteRemoteCourse(item)">
                                                    Excluir
                                                </button>
                                            }
                                        </ng-template>
                                    </nifty-grid-column>
                                </grid-table>
                            </div>
                        </div>

                        <pricing-demo/>

                        <div class="card mb-3">
                            <div class="card-body">
                                <h2 class="h5">Tabela limpa — sem faixa lateral</h2>
                                <p class="text-muted small">Headers suaves, divisórias horizontais e edição inline.
                                    Clique no lápis ou dê duplo clique no curso.</p>
                                <grid-table #cleanGrid appearance="clean" header-style="muted" [show-footer]="false"
                                            table-key="demo-clean" user-key="demo-user" [row-details]="apiRowDetails"
                                            [columns]="cleanColumns" [data]="cleanRows()" [per-page]="5"
                                            (itemChanged)="onCleanChanged($event)">
                                    <nifty-grid-column column="situacao">
                                        <ng-template let-item>
                                            <span class="clean-status" [style.color]="item.cor"
                                                  [style.background]="item.fundo">{{ item.situacao }}</span>
                                        </ng-template>
                                    </nifty-grid-column>
                                    <nifty-grid-column column="acoes">
                                        <ng-template let-item>
                                            <button type="button" class="ngt-icon-button"
                                                    [attr.aria-label]="'Editar ' + item.nome"
                                                    (click)="$event.stopPropagation(); editCleanName(item.id)">
                                                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"
                                                     aria-hidden="true">
                                                    <path d="m16 3 5 5-12 12-6 1 1-6L16 3Zm-11 13-.5 3.5L8 19l10-10-3-3L5 16Z"/>
                                                </svg>
                                            </button>
                                        </ng-template>
                                    </nifty-grid-column>
                                </grid-table>
                            </div>
                        </div>

                        <!-- Painel de Log de Edições em Tempo Real -->
                        <div class="card">
                            <div class="card-body py-2 px-3">
                                <div class="d-flex align-items-center justify-content-between mb-2">
                                    <h6 class="mb-0 fw-semibold">
                                        Histórico de Edições e Eventos ({{ editLogs().length }})
                                    </h6>
                                    @if (editLogs().length) {
                                        <button class="btn btn-xs btn-outline-secondary" type="button"
                                                (click)="clearLogs()">
                                            Limpar histórico
                                        </button>
                                    }
                                </div>
                                @if (editLogs().length === 0) {
                                    <div class="text-muted small py-1">
                                        Nenhuma edição realizada ainda. Experimente editar células na tabela principal
                                        ou expandir uma sub-table!
                                    </div>
                                } @else {
                                    <div class="table-responsive" style="max-height: 180px; overflow-y: auto;">
                                        <table class="table table-sm table-hover mb-0 small align-middle">
                                            <thead>
                                            <tr>
                                                <th>Horário</th>
                                                <th>Origem</th>
                                                <th>Registro</th>
                                                <th>Coluna (<kbd>field</kbd>)</th>
                                                <th>Novo Valor</th>
                                            </tr>
                                            </thead>
                                            <tbody>
                                                @for (log of editLogs(); track log.id) {
                                                    <tr>
                                                        <td class="text-muted">{{ log.time }}</td>
                                                        <td>
                              <span class="badge"
                                    [class.bg-primary]="log.target === 'Curso (Principal)'"
                                    [class.bg-info]="log.target === 'Turma (Sub-table)'"
                                    [class.bg-secondary]="log.target === 'Ação / Contexto'">
                                {{ log.target }}
                              </span>
                                                        </td>
                                                        <td class="fw-semibold">{{ log.rowLabel }}</td>
                                                        <td>{{ log.columnText }} (<code>{{ log.field }}</code>)</td>
                                                        <td><code>{{ log.value }}</code></td>
                                                    </tr>
                                                }
                                            </tbody>
                                        </table>
                                    </div>
                                }
                            </div>
                        </div>

                    </div>
                </div>
            </section>
        </div>
    `,
    styles: [`
        .demo-table-header {
            position: sticky;
            top: 0;
            z-index: 20;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px 12px;
            margin-bottom: 16px;
            padding: 10px 14px;
            border: 1px solid #d0d4e4;
            border-radius: 10px;
            background: rgba(255, 255, 255, .96);
            box-shadow: 0 2px 8px rgba(11, 20, 30, .08);
            backdrop-filter: blur(6px);
        }

        .demo-table-header__label {
            color: #454d60;
            font-size: 11px;
            font-weight: 600;
        }

        .demo-table-header__options {
            display: flex;
            flex: 1;
            flex-wrap: wrap;
            gap: 4px;
        }

        .demo-table-header__options button,
        .appearance-tabs__list button {
            padding: 4px 10px;
            border: 1px solid #dce1ea;
            border-radius: 999px;
            background: #fff;
            color: #596173;
            font: inherit;
            font-size: 11px;
            cursor: pointer;
        }

        .demo-table-header__options button:hover,
        .appearance-tabs__list button:hover {
            border-color: #aeb8c7;
        }

        .demo-table-header__options button.is-active {
            border-color: #003d82;
            background: #003d82;
            color: #fff;
        }

        .demo-table-header__code {
            color: #596173;
            font-size: 11px;
        }

        .appearance-tabs h2 {
            margin: 0 0 3px;
            font-size: 16px;
        }

        .appearance-tabs__list {
            display: flex;
            flex-wrap: wrap;
            gap: 2px;
            margin: 12px 0 0;
            border-bottom: 1px solid #dce1ea;
        }

        .appearance-tabs__list button {
            margin-bottom: -1px;
            border-color: transparent;
            border-radius: 6px 6px 0 0;
            background: transparent;
            font-size: 12px;
        }

        .appearance-tabs__list button.is-active {
            border-color: #dce1ea #dce1ea #fff;
            background: #fff;
            color: #003d82;
            font-weight: 600;
        }

        .appearance-tabs__panel {
            padding-top: 12px;
        }

        .appearance-tabs__description {
            margin: 0 0 10px;
            color: #596173;
            font-size: 12px;
        }

        .clean-status {
            display: inline-flex;
            padding: 3px 8px;
            border-radius: 999px;
            font-size: 12px;
            line-height: 1.2;
        }

        .data-source-demo__header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
            margin-bottom: 12px;
        }

        .data-source-demo__header h2 {
            margin: 0 0 3px;
            font-size: 16px;
        }

        .data-source-demo__header p {
            margin: 0;
        }

        .data-source-demo__warning {
            max-width: 430px;
            padding: 6px 9px;
            border: 1px solid #f5d38d;
            border-radius: 5px;
            background: #fff8e8;
            color: #7a5411;
            font-size: 10.5px;
        }

        .data-source-demo__options {
            display: grid;
            grid-template-columns: repeat(5, minmax(130px, 1fr));
            gap: 6px;
            margin-bottom: 9px;
        }

        .data-source-demo__options button {
            display: flex;
            min-height: 48px;
            flex-direction: column;
            align-items: flex-start;
            justify-content: center;
            padding: 7px 9px;
            border: 1px solid #dce1ea;
            border-radius: 5px;
            background: #fff;
            color: #454d60;
            text-align: left;
            cursor: pointer;
        }

        .data-source-demo__options button.is-active {
            border-color: #003d82;
            background: #eef5fc;
            box-shadow: inset 0 0 0 1px #003d82;
        }

        .data-source-demo__options button:disabled {
            opacity: .48;
            cursor: not-allowed;
        }

        .data-source-demo__options strong {
            font-size: 10.5px;
        }

        .data-source-demo__options small {
            margin-top: 2px;
            color: #7d8491;
            font-size: 9px;
            line-height: 1.25;
        }

        .data-source-demo__code {
            margin-bottom: 12px;
            padding: 7px 9px;
            overflow-x: auto;
            border-radius: 5px;
            background: #f3f5f8;
            color: #34445b;
            font-size: 10.5px;
            white-space: nowrap;
        }

        .demo-guide {
            overflow: hidden;
        }

        .demo-guide__header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 20px;
            padding: 18px 20px 14px;
            border-bottom: 1px solid #e6e9f0;
        }

        .demo-guide__eyebrow {
            color: #676879;
            font-size: 10px;
            font-weight: 600;
            letter-spacing: .08em;
            text-transform: uppercase;
        }

        .demo-guide h2 {
            margin: 3px 0 4px;
            color: #202633;
            font-size: 17px;
        }

        .demo-guide h3 {
            margin: 0 0 4px;
            color: #323338;
            font-size: 13px;
        }

        .demo-guide p {
            margin: 0;
            color: #676879;
            font-size: 11.5px;
            line-height: 1.5;
        }

        .demo-guide__selection {
            flex: 0 0 auto;
            padding: 5px 9px;
            border-radius: 14px;
            background: #f1f3f6;
            color: #526074;
            font-size: 10.5px;
        }

        .demo-guide__meta {
            display: flex;
            flex: 0 0 auto;
            flex-direction: column;
            align-items: flex-end;
            gap: 7px;
        }

        .demo-guide__cdn {
            color: #003d82;
            font-size: 10.5px;
            font-weight: 500;
            text-decoration: none;
        }

        .demo-guide__cdn:hover {
            text-decoration: underline;
        }

        .demo-configurator {
            display: grid;
            grid-template-columns: minmax(0, 1.35fr) minmax(280px, .65fr);
            gap: 20px;
            padding: 14px 20px;
            border-bottom: 1px solid #e6e9f0;
            background: #fbfcfd;
        }

        .demo-configurator__group {
            min-width: 0;
            margin: 0;
            padding: 0;
            border: 0;
        }

        .demo-configurator__group legend {
            margin-bottom: 8px;
            color: #454d60;
            font-size: 11px;
            font-weight: 600;
        }

        .demo-configurator__group--utilities {
            grid-column: 1 / -1;
        }

        .demo-utility-options {
            display: flex;
            flex-wrap: wrap;
            gap: 16px;
        }

        .demo-utility-options label {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            color: #596173;
            font-size: 10.5px;
            cursor: pointer;
        }

        .demo-utility-options input {
            width: 14px;
            height: 14px;
            margin: 0;
            accent-color: #003d82;
        }

        .demo-theme-options {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
        }

        .demo-theme-option {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            min-height: 28px;
            padding: 3px 8px;
            border: 1px solid #dce1ea;
            border-radius: 5px;
            background: #fff;
            color: #596173;
            font: inherit;
            font-size: 10.5px;
            cursor: pointer;
        }

        .demo-theme-option:hover {
            border-color: #aeb8c7;
        }

        .demo-theme-option.is-active {
            border-color: #687386;
            box-shadow: inset 0 0 0 1px #687386;
            color: #202633;
            font-weight: 600;
        }

        .demo-theme-option__swatch {
            width: 12px;
            height: 12px;
            border: 1px solid #00000012;
            border-radius: 50%;
        }

        .demo-table-style-options {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 5px;
        }

        .demo-table-style-options button {
            display: flex;
            min-width: 0;
            min-height: 48px;
            flex-direction: column;
            align-items: flex-start;
            justify-content: center;
            padding: 6px 8px;
            border: 1px solid #dce1ea;
            border-radius: 5px;
            background: #fff;
            color: #454d60;
            text-align: left;
            cursor: pointer;
        }

        .demo-table-style-options button.is-active {
            border-color: #687386;
            background: #f1f3f6;
            box-shadow: inset 0 0 0 1px #687386;
        }

        .demo-table-style-options strong {
            font-size: 10.5px;
        }

        .demo-table-style-options small {
            margin-top: 2px;
            overflow: hidden;
            color: #7d8491;
            font-size: 9px;
            line-height: 1.25;
        }

        .demo-editing-help {
            padding: 14px 20px 18px;
        }

        .demo-editing-help__intro {
            display: flex;
            align-items: baseline;
            gap: 12px;
            margin-bottom: 10px;
        }

        .demo-editor-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(170px, 1fr));
            gap: 7px;
        }

        .demo-editor-card {
            min-width: 0;
            padding: 9px 10px;
            border: 1px solid #e1e5ec;
            border-radius: 6px;
            background: #fff;
        }

        .demo-editor-card__title {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 5px;
            margin-bottom: 7px;
        }

        .demo-editor-card code {
            padding: 2px 5px;
            border-radius: 3px;
            background: #eef1f5;
            color: #34445b;
            font-size: 10px;
        }

        .demo-editor-card__title span {
            overflow: hidden;
            color: #8a919f;
            font-size: 8.5px;
            letter-spacing: .04em;
            text-overflow: ellipsis;
            text-transform: uppercase;
            white-space: nowrap;
        }

        .demo-editor-card > strong {
            display: block;
            margin-bottom: 3px;
            color: #323338;
            font-size: 11px;
        }

        .demo-editor-card p {
            font-size: 10px;
            line-height: 1.4;
        }

        @media (max-width: 1100px) {
            .demo-editor-grid {
                grid-template-columns: repeat(3, minmax(150px, 1fr));
            }
        }

        @media (max-width: 760px) {
            .demo-guide__header, .demo-editing-help__intro {
                flex-direction: column;
            }

            .demo-guide__meta {
                align-items: flex-start;
            }

            .demo-configurator {
                grid-template-columns: 1fr;
            }

            .demo-editor-grid {
                grid-template-columns: repeat(2, minmax(130px, 1fr));
            }

            .data-source-demo__options {
                grid-template-columns: repeat(2, minmax(130px, 1fr));
            }
        }

        @media (max-width: 460px) {
            .demo-editor-grid, .demo-table-style-options {
                grid-template-columns: 1fr;
            }
        }
    `],
})
export class App {
    private readonly demoHttp = inject(HttpClient);
    readonly mainGrid = viewChild<GridTableComponent>('mainGrid');
    readonly cleanGrid = viewChild<GridTableComponent>('cleanGrid');
    readonly remoteGrid = viewChild<GridTableComponent>('remoteGrid');
    readonly apiRowDetails: GridRowDetailsConfig | null = typeof location !== 'undefined' && new URLSearchParams(location.search).get('details') === 'local' ? null : {
        author: 'Usuário Demo',
        comments: {
            endpoint: 'http://localhost:3000/gridComments',
            headers: {'X-Demo-Client': 'grid-table'},
            queryBuilder: scope => this.buildDetailsQuery(scope)
        },
        activities: {
            endpoint: 'http://localhost:3000/gridActivities',
            headers: {'X-Demo-Client': 'grid-table'},
            queryBuilder: scope => this.buildDetailsQuery(scope)
        },
    };

    private buildDetailsQuery(scope: GridDetailScope): Record<string, string> {
        return {_where: JSON.stringify(Object.fromEntries(Object.entries(scope).map(([key, value]) => [key, {eq: value}])))};
    }

    readonly jsonServerEnabled = jsonServerEnabled;
    readonly jsonServerRemote: GridRemoteConfig = {
        endpoint: 'http://localhost:3000/courses',
        dialect: 'json-server-v1',
        headers: {'X-Demo-Client': 'grid-table'},
        queryBuilder: query => this.buildDemoQuery(query),
    };
    readonly jsonServerCustomAdapter: GridDataAdapter = new GridRestDataAdapter(this.demoHttp, this.jsonServerRemote);
    readonly dataMode = signal<DemoDataMode>(this.jsonServerEnabled ? 'rest' : 'local');
    readonly dataSourceOptions: ReadonlyArray<{
        value: DemoDataMode;
        label: string;
        description: string;
        remote: boolean
    }> = [
        {value: 'local', label: 'Dados locais', description: 'Array mantido pelo componente', remote: false},
        {value: 'rest', label: 'Endpoint REST', description: 'Configuração por endpoint e headers', remote: true},
        {value: 'custom', label: 'DataSource próprio', description: 'Implementação de GridDataAdapter', remote: true},
        {value: 'definition', label: 'Schema remoto', description: 'Colunas e settings vindos da API', remote: true},
        {value: 'bootstrap', label: 'Bootstrap', description: 'Schema, preferências e primeira página', remote: true},
    ];
    readonly localDataSourceColumns: IGridColumn[] = [
        {field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment', sticky: true, width: '50px'},
        {
            field: 'name',
            columnDef: 'name',
            text: 'Curso / Turma',
            type: 'text',
            editable: true,
            sort: true,
            sticky: true,
            width: '280px',
            options: {inline: true}
        },
        {
            field: 'campus',
            columnDef: 'campus',
            text: 'Campus',
            type: 'text',
            editable: true,
            width: '190px',
            options: {inline: true}
        },
        {
            field: 'ownerId',
            columnDef: 'owner',
            text: 'Responsável',
            type: 'person',
            editable: true,
            width: '190px',
            list: DEMO_USERS,
            options: {valueField: 'id', labelField: 'name'}
        },
        {
            field: 'status',
            columnDef: 'status',
            text: 'Situação',
            type: 'status',
            editable: true,
            width: '150px',
            list: DEMO_COURSE_STATUS,
            options: {statusStorageKey: 'value'}
        },
        {
            field: 'installment',
            columnDef: 'installment',
            text: 'Parcela',
            type: 'currency',
            editable: true,
            width: '130px'
        },
        {
            field: 'duration',
            columnDef: 'duration',
            text: 'Duração',
            type: 'text',
            editable: true,
            align: 'right',
            width: '100px',
            options: {inline: true}
        },
        {
            field: 'active',
            columnDef: 'active',
            text: 'Ativo',
            type: 'switcher',
            editable: true,
            bulkUpdate: true,
            width: '100px'
        },
        {
            field: 'modality',
            columnDef: 'modality',
            text: 'Modalidade',
            type: 'select',
            editable: true,
            width: '160px',
            list: DEMO_MODALIDADES,
            options: {inline: true, valueField: 'id', labelField: 'text'}
        },
        {
            field: 'shift',
            columnDef: 'shift',
            text: 'Turno',
            type: 'select',
            editable: true,
            width: '150px',
            list: DEMO_TURNOS,
            options: {valueField: 'id', labelField: 'text'}
        },
        {
            field: 'startDate',
            columnDef: 'startDate',
            text: 'Início',
            type: 'date',
            editable: true,
            width: '130px',
            options: {storageFormat: 'DD/MM/YYYY'}
        },
        {field: 'notes', columnDef: 'notes', text: 'Observações', type: 'textbox', editable: true, width: '220px'},
        {
            field: 'total',
            columnDef: 'total',
            text: 'Total calculado',
            type: 'currency',
            width: '150px',
            valueGetter: row => Number(row['installment'] ?? 0) * Number(row['duration'] ?? 0)
        },
        {field: 'id', columnDef: 'actions', text: 'Ações', type: 'text', width: '90px', resizable: false},
    ];
    readonly apiDataSourceColumns: IGridColumn[] = this.localDataSourceColumns.map(column => {
        if (column.type === 'person') return {
            ...column,
            list: undefined,
            options: {...column.options, catalog: 'users'}
        };
        if (column.type === 'status') return {
            ...column,
            list: undefined,
            options: {...column.options, catalog: 'courseStatuses', canEditStatusList: true}
        };
        if (column.type === 'select' || column.type === 'select2') return {
            ...column,
            list: undefined,
            options: {
                ...column.options,
                catalog: column.columnDef === 'modality' ? 'modalities' : 'shifts',
                labelField: 'name'
            }
        };
        return {...column};
    });
    readonly localDataSourceRows: IGridRow[] = Array.from({length: 30}, (_, index) => ({
        id: `local-${index + 1}`,
        name: `Curso local ${String(index + 1).padStart(2, '0')}`,
        campus: ['Chácara Santo Antônio', 'Paraíso', 'Tatuapé'][index % 3],
        ownerId: DEMO_USERS[index % DEMO_USERS.length].id,
        status: ['ATIVO', 'EM_REVISAO', 'SUSPENSO', 'PLANEJADO'][index % 4],
        installment: 500 + index * 25,
        duration: [24, 36, 48, 60][index % 4],
        active: index % 3 !== 2,
        modality: 'Presencial', shift: 'Matutino', startDate: '15/02/2026', notes: '', comments: [],
        classes: [{
            id: `local-class-${index + 1}`,
            name: `Turma local ${index + 1}`,
            installment: 500,
            duration: 24,
            active: true,
            comments: []
        }],
    }));
    readonly jsonServerCatalogs = {
        users: {endpoint: 'http://localhost:3000/users'},
        modalities: {endpoint: 'http://localhost:3000/modalities'},
        shifts: {endpoint: 'http://localhost:3000/shifts'},
        courseStatuses: {
            endpoint: 'http://localhost:3000/statusLists/course-status',
            writeEndpoint: 'http://localhost:3000/statusLists/course-status',
            writeMethod: 'patch' as const,
        },
    };
    readonly dataSourceColumns = computed(() => ['definition', 'bootstrap'].includes(this.dataMode()) ? this.apiDataSourceColumns.filter(column => column.columnDef === 'total') : this.dataMode() === 'local' ? this.localDataSourceColumns : this.apiDataSourceColumns);
    readonly dataSourceSubColumns = computed(() => (this.dataMode() === 'local' ? this.localDataSourceColumns : this.apiDataSourceColumns).filter(column => !['comments', 'actions'].includes(column.columnDef)));
    readonly dataSourceSubRemote = computed(() => this.dataMode() === 'local' ? null : this.remoteClasses);
    readonly remoteDemoSettings = computed(() => ({
        theme: this.demoTheme(),
        appearance: this.demoAppearance(),
        headerStyle: this.demoHeaderStyle(),
        density: this.demoDensity(),
        rowAccent: this.demoRowAccent(),
        stripedRows: this.demoStripedRows(),
        subtableConnectors: this.demoSubtableConnectors()
    }));
    private readonly remoteClassConfigs = new Map<string, GridRemoteConfig>();
    private readonly remoteClasses = (row: IGridRow): GridRemoteConfig => {
        const id = String(row.id);
        let config = this.remoteClassConfigs.get(id);
        if (!config) {
            config = {
                ...this.jsonServerRemote,
                endpoint: 'http://localhost:3000/classes',
                queryBuilder: query => this.buildDemoQuery(query, id)
            };
            this.remoteClassConfigs.set(id, config);
        }
        return config;
    };

    private buildDemoQuery(query: GridQuery, courseId?: string): Record<string, string | number> {
        const where: Record<string, unknown> = courseId ? {courseId: {eq: courseId}} : {};
        if (query.filter) where['or'] = ['name', 'campus', 'notes', 'status', 'modality', 'shift'].map(field => ({[field]: {contains: query.filter}}));
        return {
            _page: query.page,
            _per_page: query.pageSize,
            _sort: query.sort ? `${query.sort.direction === 'desc' ? '-' : ''}${query.sort.field}` : '',
            _where: JSON.stringify(where)
        };
    }

    readonly dataSourceRows = computed(() => this.dataMode() === 'local' ? this.localDataSourceRows : []);
    readonly dataSourceRemote = computed<GridRemoteConfig | null>(() => ['rest', 'definition', 'bootstrap'].includes(this.dataMode()) ? this.jsonServerRemote : null);
    readonly dataSourceAdapter = computed<GridDataAdapter | null>(() => this.dataMode() === 'custom' ? this.jsonServerCustomAdapter : null);
    readonly dataSourceCatalogs = computed(() => ['rest', 'custom'].includes(this.dataMode()) ? this.jsonServerCatalogs : {});
    readonly dataSourceDefinitionEndpoint = computed(() => this.dataMode() === 'definition' ? 'http://localhost:3000/gridDefinitions/courses' : '');
    readonly dataSourceBootstrapEndpoint = computed(() => this.dataMode() === 'bootstrap' ? 'http://localhost:3000/gridBootstrap/courses' : '');
    readonly dataSourcePreferencesEndpoint = computed(() => ['rest', 'custom', 'definition', 'bootstrap'].includes(this.dataMode()) ? 'http://localhost:3000/gridPreferences/demo-user__courses' : '');
    readonly activeDataSourceExample = computed(() => ({
        local: '[data]="rows"',
        rest: '[remote]="{ endpoint, headers, dialect }"',
        custom: '[data-source]="myGridDataAdapter"',
        definition: 'definition-endpoint="/gridDefinitions/courses"',
        bootstrap: 'bootstrap-endpoint="/gridBootstrap/courses"',
    }[this.dataMode()]));
    readonly demoTheme = signal<GridTheme>('gray');
    readonly demoTableStyle = signal<DemoTableStyle>('board');
    readonly demoAppearance = computed<GridTableAppearance>(() => {
        const style = this.demoTableStyle();
        if (style.startsWith('static-')) return style.slice('static-'.length) as GridTableAppearance;
        return ['clean', 'striped', 'compact', 'comfortable'].includes(style) ? 'clean' : 'grid';
    });
    readonly demoHeaderStyle = computed<'default' | 'muted' | 'board'>(() => {
        const style = this.demoTableStyle();
        return ['clean', 'striped', 'compact', 'comfortable'].includes(style) ? 'muted' : style === 'board' ? 'board' : 'default';
    });
    readonly demoRowAccent = computed(() => this.demoAppearance() === 'grid');
    readonly demoDensity = computed<'compact' | 'default' | 'comfortable'>(() => {
        const style = this.demoTableStyle();
        return style === 'compact' ? 'compact' : style === 'comfortable' ? 'comfortable' : 'default';
    });
    readonly demoStripedRows = computed(() => this.demoTableStyle() === 'striped');
    readonly demoSubtableConnectors = computed(() => ['grid', 'board'].includes(this.demoTableStyle()));
    readonly showSubSelection = signal(true);
    readonly showSubComments = signal(true);
    readonly themeOptions: ReadonlyArray<{ value: GridTheme; label: string; color: string }> = [
        {value: 'gray', label: 'Cinza', color: '#8a919f'},
        {value: 'brand', label: 'Azul UNIP', color: '#003d82'},
        {value: 'primary', label: 'Azul', color: '#579bfc'},
        {value: 'mint', label: 'Verde', color: '#00c875'},
        {value: 'teal', label: 'Turquesa', color: '#00a9c7'},
        {value: 'purple', label: 'Roxo', color: '#a25ddc'},
        {value: 'orange', label: 'Laranja', color: '#fdab3d'},
        {value: 'danger', label: 'Vermelho', color: '#e2445c'},
        {value: 'navy-blue', label: 'Marinho', color: '#225091'},
    ];
    readonly tableStyleOptions: ReadonlyArray<{ value: DemoTableStyle; label: string; description: string }> = [
        {value: 'grid', label: 'Com bordas', description: 'Conferência e relatórios'},
        {value: 'board', label: 'Board', description: 'Header branco e compacto'},
        {value: 'clean', label: 'Limpa', description: 'Sem faixa lateral'},
        {value: 'striped', label: 'Listrada', description: 'Leitura de muitas linhas'},
        {value: 'compact', label: 'Compacta', description: 'Mais dados na tela'},
        {value: 'comfortable', label: 'Confortável', description: 'Mais espaço por linha'},
        {value: 'static-basic', label: 'Básica', description: 'Divisórias horizontais'},
        {value: 'static-striped', label: 'Zebrada', description: 'Linhas alternadas (Nifty)'},
        {value: 'static-hover', label: 'Hover', description: 'Destaque ao passar o mouse'},
        {value: 'static-small', label: 'Pequena', description: 'Compacta (Nifty)'},
        {value: 'static-borderless', label: 'Sem bordas', description: 'Sem divisórias'},
        {value: 'static-bordered', label: 'Bordas completas', description: 'Bordas em todas as células'},
    ];
    readonly appearanceTabs: ReadonlyArray<{ value: GridTableAppearance | 'examples'; label: string; description: string }> = [
        {value: 'grid', label: 'Grid', description: 'Padrão: bordas completas, faixa lateral colorida e hover.'},
        {value: 'clean', label: 'Clean', description: 'Sem faixa lateral e sem divisórias verticais; cabeçalho suave.'},
        {value: 'basic', label: 'Basic', description: 'Tabela estática do Nifty com divisórias horizontais.'},
        {value: 'striped', label: 'Striped', description: 'Linhas alternadas; ativa striped-rows automaticamente.'},
        {value: 'hover', label: 'Hover', description: 'Destaca a linha sob o cursor.'},
        {value: 'small', label: 'Small', description: 'Densidade compacta por padrão.'},
        {value: 'borderless', label: 'Borderless', description: 'Sem bordas nem divisórias.'},
        {value: 'bordered', label: 'Bordered', description: 'Bordas em todas as células.'},
        {value: 'examples', label: 'Novos exemplos ✦', description: 'Recursos do grid-table em exemplos interativos.'},
    ];
    readonly activeAppearanceTab = signal<GridTableAppearance | 'examples'>('grid');
    readonly activeAppearance = computed(() => this.activeAppearanceTab() as GridTableAppearance);
    readonly activeAppearanceTabInfo = computed(() => this.appearanceTabs.find(tab => tab.value === this.activeAppearanceTab())!);
    readonly appearanceTabColumns: IGridColumn[] = [
        {columnDef: 'curso', field: 'nome', text: 'Curso', type: 'text', width: '40%', editable: true, options: {inline: true}},
        {columnDef: 'campus', field: 'campus', text: 'Campus', type: 'text', width: '25%'},
        {columnDef: 'situacao', field: 'situacao', text: 'Situação', type: 'text', width: '20%'},
        {columnDef: 'alunos', field: 'alunos', text: 'Alunos', type: 'text', width: '15%', align: 'right'},
    ];
    readonly appearanceTabRows = signal<IGridRow[]>([
        {id: 'tab-1', nome: 'Análise e Desenvolvimento de Sistemas', campus: 'Chácara Santo Antônio', situacao: 'Ativo', alunos: '1.284'},
        {id: 'tab-2', nome: 'Engenharia Civil', campus: 'Paraíso', situacao: 'Em revisão', alunos: '876'},
        {id: 'tab-3', nome: 'Pedagogia', campus: 'Alphaville', situacao: 'Suspenso', alunos: '312'},
        {id: 'tab-4', nome: 'Direito', campus: 'Tatuapé', situacao: 'Ativo', alunos: '1.032'},
        {id: 'tab-5', nome: 'Administração', campus: 'Chácara Santo Antônio', situacao: 'Planejado', alunos: '654'},
        {id: 'tab-6', nome: 'Ciência da Computação', campus: 'Paraíso', situacao: 'Ativo', alunos: '921'},
    ]);

    onAppearanceTabChanged(change: IGridItemChangePayload): void {
        this.appearanceTabRows.update(rows => rows.map(row => row.id === change.element.id ? {...row, [change.column.field]: change.newValue} : row));
    }

    onAppearanceTabKeydown(event: KeyboardEvent): void {
        const tabs = this.appearanceTabs.map(tab => tab.value);
        const index = tabs.indexOf(this.activeAppearanceTab());
        const next = event.key === 'ArrowRight' ? index + 1 : event.key === 'ArrowLeft' ? index - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -2;
        if (next === -2) return;
        event.preventDefault();
        const target = tabs[(next + tabs.length) % tabs.length];
        this.activeAppearanceTab.set(target);
        (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${target}"]`)?.focus();
    }
    readonly editorTypeDocs = [
        {
            type: 'text',
            mode: 'Inline ou popup',
            title: 'Texto curto',
            description: 'Edição rápida na célula ou em popup configurável.'
        },
        {
            type: 'select / select2',
            mode: 'Inline ou popup',
            title: 'Lista de opções',
            description: 'Busca, valor/label customizados e dados locais ou remotos.'
        },
        {
            type: 'status',
            mode: 'Popup',
            title: 'Etiquetas',
            description: 'Busca, criação, gerenciamento e cores personalizadas.'
        },
        {
            type: 'person',
            mode: 'Inline ou popup',
            title: 'Pessoa',
            description: 'Busca por nome, e-mail ou função, com avatar.'
        },
        {
            type: 'currency',
            mode: 'Popup',
            title: 'Moeda',
            description: 'Entrada decimal brasileira armazenada como número.'
        },
        {type: 'date', mode: 'Popup', title: 'Data', description: 'Calendário compacto com Hoje, Limpar e formatos.'},
        {
            type: 'textbox',
            mode: 'Popup',
            title: 'Texto longo',
            description: 'Editor multilinha para observações e descrições.'
        },
        {
            type: 'switcher',
            mode: 'Direto + massa',
            title: 'Ativo/Inativo',
            description: 'Toggle na célula e aplicação em todas as linhas.'
        },
        {
            type: 'comment',
            mode: 'Aside',
            title: 'Comentários',
            description: 'Conversa, atividades e histórico lateral do item.'
        },
        {
            type: 'valueGetter',
            mode: 'Somente leitura',
            title: 'Coluna calculada',
            description: 'Deriva o valor de outros campos e recalcula automaticamente.'
        },
        {
            type: 'template',
            mode: 'Customizado',
            title: 'Template livre',
            description: 'Conteúdo e ações próprios com grid-column.'
        },
    ] as const;
    readonly cleanColumns: IGridColumn[] = [
        {columnDef: 'comments', field: 'comments', text: 'Comentários', type: 'comment', width: '6%'},
        {
            columnDef: 'curso',
            field: 'nome',
            text: 'Curso',
            type: 'text',
            width: '34%',
            editable: true,
            options: {inline: true}
        },
        {columnDef: 'campus', field: 'campus', text: 'Campus', type: 'text', width: '25%'},
        {columnDef: 'situacao', field: 'situacao', text: 'Situação', type: 'text', width: '15%'},
        {columnDef: 'alunos', field: 'alunos', text: 'Alunos', type: 'text', width: '12%', align: 'right'},
        {columnDef: 'acoes', field: 'id', text: 'Ações', type: 'text', width: '8%', align: 'center'},
    ];
    readonly cleanRows = signal<IGridRow[]>([
        {
            id: 'clean-1',
            nome: 'Análise e Desenvolvimento de Sistemas',
            campus: 'Chácara Santo Antônio',
            situacao: 'Ativo',
            alunos: '1.284',
            cor: '#086c51',
            fundo: '#d1fae5'
        },
        {
            id: 'clean-2',
            nome: 'Engenharia Civil',
            campus: 'Paraíso',
            situacao: 'Em revisão',
            alunos: '876',
            cor: '#92400e',
            fundo: '#fef3c7'
        },
        {
            id: 'clean-3',
            nome: 'Pedagogia',
            campus: 'Alphaville',
            situacao: 'Suspenso',
            alunos: '312',
            cor: '#b91c1c',
            fundo: '#fee2e2'
        },
    ]);

    onCleanChanged(change: IGridItemChangePayload): void {
        this.cleanRows.update(rows => rows.map(row => row.id === change.element.id ? {
            ...row,
            [change.column.field]: change.newValue
        } : row));
    }

    editCleanName(id: string): void {
        const grid = this.cleanGrid();
        const rowIndex = grid?.dataSource.data.findIndex(row => row.id === id) ?? -1;
        if (grid && rowIndex >= 0) grid.activeCell.set({rowIndex, colIndex: 0});
        grid?.gridTableEl()?.nativeElement.querySelector(`[data-row-id="${id}"] grid-text-cell`)
            ?.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    }

    createRemoteCourse(): void {
        this.remoteGrid()?.createRemoteRow({
            name: `Novo curso ${Date.now()}`,
            campus: 'Chácara Santo Antônio',
            status: 'PLANNED',
            ownerId: 'u1',
            installment: 750,
            duration: 24,
            active: true,
        }).subscribe();
    }

    deleteRemoteCourse(row: IGridRow): void {
        this.remoteGrid()?.deleteRemoteRow(row).subscribe();
    }

    readonly subPerPage = signal<number>(10);
    readonly selectedSubIds = signal<ReadonlySet<string>>(new Set());
    readonly editLogs = signal<EditLogEntry[]>([]);
    private logSeq = 0;

    // Configuração de persistência HTTP simulada pelo mockBackendInterceptor
    persistConfig: GridPersistConfig = {
        method: 'patch',
        bodyMode: 'columns',
        endpoint: 'http://localhost:3000/concourse-courses',
    };

    subPersistConfig: GridPersistConfig = {
        method: 'patch',
        bodyMode: 'patch',
        endpoint: 'http://localhost:3000/offerings',
    };

    // ==================== COLUNAS DA TABELA PRINCIPAL ====================
    // Cobre todas as possibilidades:
    // comment, text (popup), text (inline), select (inline), select2 (popup),
    // person (popup), status (picker + editor de cores + bulkUpdate),
    // currency (popup + bulkUpdate), date (datepicker + bulkUpdate),
    // textbox (multilinha), switcher (toggle + bulkUpdate) e custom template (actions)
    columns: IGridColumn[] = [
        {
            type: 'comment',
            field: 'comments',
            columnDef: 'comments',
            text: 'Comentários',
            sticky: true,
            editable: false,
            sort: false,
        },
        {
            field: 'nome',
            text: 'Curso',
            columnDef: 'course',
            type: 'text',
            sort: true,
            editable: true,
            sticky: true,
            width: '380px',
        },
        {
            field: 'campus',
            text: 'Campus',
            columnDef: 'campus',
            type: 'text',
            sort: true,
            editable: true,
            width: '185px',
            options: {
                inline: true,
                placeholder: 'Digite o campus...',
            },
        },
        {
            field: 'modalidade',
            text: 'Modalidade',
            columnDef: 'modalidade',
            type: 'select',
            sort: true,
            editable: true,
            bulkUpdate: true,
            width: '190px',
            list: DEMO_MODALIDADES,
            options: {
                inline: true,
                endpoint: 'http://localhost:3000/modalidades',
                valueField: 'Codigo',
                labelField: 'Nome',
                placeholder: 'Selecione...',
                allowClear: true,
            },
        },
        {
            field: 'turnoPadrao',
            text: 'Turno',
            columnDef: 'turnoPadrao',
            type: 'select2',
            sort: true,
            editable: true,
            width: '165px',
            list: DEMO_TURNOS,
            options: {
                inline: false,
                endpoint: 'http://localhost:3000/turnos',
                valueField: 'Codigo',
                labelField: 'Nome',
                placeholder: 'Escolha o turno...',
                label: 'Selecione o turno padrão do curso',
            },
        },
        {
            field: 'coordenador',
            text: 'Coordenador',
            columnDef: 'coordenador',
            type: 'person',
            sort: true,
            editable: true,
            width: '195px',
            list: DEMO_USERS,
            options: {
                endpoint: 'http://localhost:3000/users',
                valueField: 'name',
                labelField: 'name',
                placeholder: 'Selecionar coordenador...',
            },
        },
        {
            field: 'situacao',
            text: 'Situação',
            headerDescription: 'Situação atual do curso. Dê duplo clique na célula para escolher uma etiqueta.',
            columnDef: 'situacao',
            type: 'status',
            sort: true,
            editable: true,
            bulkUpdate: true,
            width: '165px',
            list: DEMO_COURSE_STATUS,
            options: {
                endpoint: 'http://localhost:3000/status/:guid',
                guid: 'e901a576-a081-45e8-949b-319aacad939e',
                canEditStatusList: true,
            },
        },
        {
            field: 'alunos',
            text: 'Alunos',
            columnDef: 'alunos',
            type: 'text',
            sort: true,
            editable: true,
            align: 'right',
            width: '110px',
            options: {
                inline: true,
            },
        },
        {
            field: 'mensalidade',
            text: 'Mensalidade',
            columnDef: 'mensalidade',
            type: 'currency',
            sort: true,
            editable: true,
            bulkUpdate: true,
            align: 'right',
            width: '165px',
        },
        {
            field: 'duracaoMeses',
            text: 'Duração',
            headerDescription: 'Duração do curso em meses.',
            columnDef: 'duracaoMeses',
            type: 'text',
            sort: true,
            editable: true,
            align: 'right',
            width: '110px',
            options: {inline: true},
        },
        {
            field: 'totalCurso',
            text: 'Total do curso',
            headerDescription: 'Calculado automaticamente: mensalidade × duração.',
            columnDef: 'totalCurso',
            type: 'currency',
            sort: true,
            editable: false,
            align: 'right',
            width: '170px',
            valueGetter: row => Number(row['mensalidade'] ?? 0) * Number(row['duracaoMeses'] ?? 0),
        },
        {
            field: 'inicioInscricoes',
            text: 'Início',
            columnDef: 'inicioInscricoes',
            type: 'date',
            sort: true,
            editable: true,
            bulkUpdate: true,
            width: '140px',
            options: {
                storageFormat: 'DD/MM/YYYY',
                displayFormat: 'DD/MM/YYYY',
            },
        },
        {
            field: 'observacoes',
            text: 'Observações',
            columnDef: 'observacoes',
            type: 'textbox',
            sort: false,
            editable: true,
            width: '220px',
            options: {
                placeholder: 'Adicione observações sobre o curso...',
                multiline: true,
            },
        },
        {
            field: 'ativo',
            text: 'Ativo?',
            columnDef: 'ativo',
            type: 'switcher',
            sort: true,
            editable: true,
            bulkUpdate: true,
            class: 'nft-w110 mouse-pointer',
        },
        {
            field: 'id',
            text: 'Ações',
            columnDef: 'actions',
            type: 'text',
            sort: false,
            editable: false,
            align: 'center',
            width: '100px',
        },
    ];

    // ==================== COLUNAS DA SUB-TABLE (TURMAS DO SEMESTRE) ====================
    subColumns: IGridColumn[] = [
        {
            field: 'turma',
            text: 'Turma',
            columnDef: 'turma',
            type: 'text',
            sort: true,
            editable: true,
            sticky: true,
            options: {
                inline: true,
                placeholder: 'Nome da turma...',
            },
        },
        {
            field: 'professor',
            text: 'Responsável',
            columnDef: 'professor',
            type: 'person',
            sort: true,
            editable: true,
            width: '190px',
            list: DEMO_USERS,
            options: {
                inline: true,
                endpoint: 'http://localhost:3000/users',
                valueField: 'name',
                labelField: 'name',
            },
        },
        {
            field: 'turno',
            text: 'Turno',
            columnDef: 'turno',
            type: 'select',
            sort: true,
            editable: true,
            bulkUpdate: true,
            width: '155px',
            list: DEMO_TURNOS,
            options: {
                inline: true,
                endpoint: 'http://localhost:3000/turnos',
                valueField: 'Codigo',
                labelField: 'Nome',
            },
        },
        {
            field: 'dataInicio',
            text: 'Data de Início',
            headerDescription: 'Data de início da turma.',
            columnDef: 'dataInicio',
            type: 'date',
            sort: true,
            editable: true,
            bulkUpdate: true,
            width: '140px',
            options: {
                storageFormat: 'DD/MM/YYYY',
                displayFormat: 'DD/MM/YYYY',
            },
        },
        {
            field: 'custoTurma',
            text: 'Custo Turma',
            columnDef: 'custoTurma',
            type: 'currency',
            sort: true,
            editable: true,
            align: 'right',
            width: '140px',
        },
        {
            field: 'alunos',
            text: 'Alunos / Vagas',
            columnDef: 'metricas',
            type: 'text',
            sort: true,
            editable: true,
            width: '165px',
        },
        {
            field: 'situacaoTurma',
            text: 'Situação',
            columnDef: 'situacaoTurma',
            headerDescription: 'Etiqueta de acompanhamento da turma.',
            type: 'status',
            sort: true,
            editable: true,
            bulkUpdate: true,
            width: '150px',
            list: DEMO_CLASS_STATUS,
            options: {
                endpoint: 'http://localhost:3000/status/:guid',
                guid: '04bf6581-9356-459a-9d6e-816bb8026997',
                canEditStatusList: true,
            },
        },
        {
            field: 'observacaoTurma',
            text: 'Notas',
            columnDef: 'observacaoTurma',
            type: 'textbox',
            sort: false,
            editable: true,
            options: {
                placeholder: 'Observação da turma...',
            },
        },
        {
            field: 'confirmada',
            text: 'Ativa?',
            columnDef: 'confirmada',
            type: 'switcher',
            sort: true,
            editable: true,
            bulkUpdate: true,
            class: 'nft-w100 mouse-pointer',
        },
        {
            field: 'id',
            text: 'Ações',
            columnDef: 'subActions',
            type: 'text',
            sort: false,
            editable: false,
            align: 'center',
            width: '80px',
        },
    ];

    // ==================== MENUS DE CONTEXTO (CLIQUE DIREITO) ====================
    contextMenuItems: IGridContextMenu[] = [
        {
            label: 'Expandir / Recolher Turmas',
            icon: 'pli-bulleted-list text-primary',
            action: (row) => this.toggleRowSubTable(row),
        },
        {
            label: 'Adicionar Nova Turma',
            icon: 'pli-add text-success',
            action: (row) => this.addTurmaToCourse(row),
        },
        {
            label: 'Alternar Ativo/Inativo',
            icon: 'pli-power-2 text-warning',
            action: (row) => {
                row['ativo'] = !row['ativo'];
                this.pushLog('Ação / Contexto', row['nome'], 'Ativo?', 'ativo', row['ativo']);
            },
        },
    ];

    subContextMenuItems: IGridContextMenu[] = [
        {
            label: 'Confirmar Turma',
            icon: 'pli-check-2 text-success',
            action: (subRow) => {
                subRow['situacaoTurma'] = 'CONFIRMADA';
                subRow['confirmada'] = true;
                this.pushLog('Turma (Sub-table)', subRow['turma'], 'Situação', 'situacaoTurma', 'CONFIRMADA');
            },
        },
        {
            label: 'Colocar Em Revisão',
            icon: 'pli-clock text-warning',
            action: (subRow) => {
                subRow['situacaoTurma'] = 'EM_REVISAO';
                this.pushLog('Turma (Sub-table)', subRow['turma'], 'Situação', 'situacaoTurma', 'EM_REVISAO');
            },
        },
    ];

    // ==================== DADOS INICIAIS (COM SUB-TABLES DE 100 ITENS) ====================
    // A primeira linha já inicia com `open: true` para exibir a sub-table imediatamente!
    rows: IGridRow[] = [
        {
            id: '1',
            guid: 'course-1',
            open: true,
            nome: 'Análise e Desenvolvimento de Sistemas',
            area: 'Tecnologia',
            campus: 'Chácara Santo Antônio',
            modalidade: 'Presencial',
            turnoPadrao: 'Noturno',
            coordenador: 'Ana Souza',
            situacao: 'ATIVO',
            alunos: 1284,
            mensalidade: 890.5,
            duracaoMeses: 24,
            inicioInscricoes: '10/02/2026',
            observacoes: 'Laboratórios atualizados para o semestre 2026.1.',
            ativo: true,
            comments: [{id: 1, text: 'Grade revisada'}, {id: 2, text: 'Alta demanda'}],
            activities: [
                {
                    id: 'activity-1',
                    type: 'status',
                    author: 'Ana Souza',
                    text: 'alterou a situação para Ativo',
                    createdAt: '2026-02-10T09:15:00'
                },
                {
                    id: 'activity-2',
                    type: 'assignment',
                    author: 'Coordenação',
                    text: 'atribuiu Ana Souza como coordenadora',
                    createdAt: '2026-02-10T09:08:00'
                },
                {
                    id: 'activity-3',
                    type: 'comment',
                    author: 'Bruno Lima',
                    text: 'adicionou um comentário',
                    detail: 'Grade revisada para o semestre 2026.1.',
                    createdAt: '2026-02-10T08:42:00'
                },
            ],
            turmas: buildLargeTurmasList('1', 'ADS', 100),
        },
        {
            id: '2',
            guid: 'course-2',
            open: false,
            nome: 'Engenharia Civil',
            area: 'Exatas',
            campus: 'Paraíso',
            modalidade: 'Hibrido',
            turnoPadrao: 'Matutino',
            coordenador: 'Bruno Lima',
            situacao: 'EM_REVISAO',
            alunos: 876,
            mensalidade: 1450.0,
            duracaoMeses: 60,
            inicioInscricoes: '15/02/2026',
            observacoes: 'Aguardando homologação dos novos kits de topografia.',
            ativo: true,
            comments: [{id: 3, text: 'Pendente vistoria'}],
            turmas: buildLargeTurmasList('2', 'ENG', 100),
        },
        {
            id: '3',
            guid: 'course-3',
            open: false,
            nome: 'Pedagogia',
            area: 'Humanas',
            campus: 'Alphaville',
            modalidade: 'Digital-EAD',
            turnoPadrao: 'Noturno',
            coordenador: 'Carla Dias',
            situacao: 'SUSPENSO',
            alunos: 312,
            mensalidade: 540.0,
            duracaoMeses: 48,
            inicioInscricoes: '20/02/2026',
            observacoes: '',
            ativo: false,
            comments: [],
            turmas: buildLargeTurmasList('3', 'PED', 100),
        },
        {
            id: '4',
            guid: 'course-4',
            open: false,
            nome: 'Administração',
            area: 'Negócios',
            campus: 'Paulista',
            modalidade: 'Presencial',
            turnoPadrao: 'Noturno',
            coordenador: 'Daniel Rocha',
            situacao: 'ATIVO',
            alunos: 1540,
            mensalidade: 980.0,
            duracaoMeses: 48,
            inicioInscricoes: '05/02/2026',
            observacoes: 'Curso com maior número de formandos.',
            ativo: true,
            comments: [{id: 4, text: 'Nota máxima ENADE'}, {id: 5, text: 'Parceria empresas'}, {
                id: 6,
                text: 'Turma extra'
            }],
            turmas: buildLargeTurmasList('4', 'ADM', 100),
        },
        {
            id: '5',
            guid: 'course-5',
            open: false,
            nome: 'Direito',
            area: 'Humanas',
            campus: 'Paraíso',
            modalidade: 'Presencial',
            turnoPadrao: 'Matutino',
            coordenador: 'Eduarda Alves',
            situacao: 'ATIVO',
            alunos: 2150,
            mensalidade: 1680.0,
            duracaoMeses: 60,
            inicioInscricoes: '03/02/2026',
            observacoes: 'Núcleo de Prática Jurídica integrado.',
            ativo: true,
            comments: [{id: 7, text: 'Selo OAB Recomenda'}],
            turmas: buildLargeTurmasList('5', 'DIR', 100),
        },
        {
            id: '6',
            guid: 'course-6',
            open: false,
            nome: 'Ciência da Computação',
            area: 'Tecnologia',
            campus: 'Tatuapé',
            modalidade: 'Semipresencial',
            turnoPadrao: 'Noturno',
            coordenador: 'Fernando Costa',
            situacao: 'PLANEJADO',
            alunos: 640,
            mensalidade: 1120.0,
            duracaoMeses: 48,
            inicioInscricoes: '01/03/2026',
            observacoes: 'Ênfase em Inteligência Artificial e Cloud.',
            ativo: true,
            comments: [],
            turmas: buildLargeTurmasList('6', 'BCC', 100),
        },
    ];

    // ==================== HANDLERS DE INTERAÇÃO E EDIÇÃO ====================
    onMainItemChanged(payload: IGridItemChangePayload): void {
        const isSub = payload.element && 'turma' in payload.element && !('nome' in payload.element);
        const label = payload.element?.['nome'] ?? payload.element?.['turma'] ?? `#${payload.element?.['id'] ?? ''}`;
        this.pushLog(
            isSub ? 'Turma (Sub-table)' : 'Curso (Principal)',
            label,
            payload.column?.text ?? payload.column?.field,
            payload.column?.field,
            payload.newValue,
        );
    }

    onMainStatusChanged(payload: IGridStatusChangePayload): void {
        const isSub = payload.element && 'turma' in payload.element && !('nome' in payload.element);
        const label =
            payload.scope === 'server'
                ? 'Todas as linhas (Servidor)'
                : (payload.element?.['nome'] ?? payload.element?.['turma'] ?? `#${payload.element?.['id'] ?? ''}`);
        this.pushLog(
            isSub ? 'Turma (Sub-table)' : 'Curso (Principal)',
            label,
            payload.column?.text ?? payload.column?.field,
            payload.column?.field,
            payload.newStatus,
        );
    }

    toggleRowSubTable(row: IGridRow): void {
        row.open = !row.open;
        this.pushLog(
            'Ação / Contexto',
            row['nome'] ?? `#${row['id']}`,
            'Sub-table',
            'open',
            row.open ? 'Expandida' : 'Recolhida',
        );
    }

    toggleFirstSubTable(): void {
        const first = this.rows[0];
        if (first) {
            this.toggleRowSubTable(first);
        }
    }

    expandAll(): void {
        this.rows = this.rows.map((r) => ({...r, open: true}));
    }

    collapseAll(): void {
        this.rows = this.rows.map((r) => ({...r, open: false}));
    }

    setSubPerPage(size: number): void {
        this.subPerPage.set(size);
        this.pushLog('Ação / Contexto', 'Sub-table', 'Itens por página', 'perPageSubItem', size);
    }

    addCourse(): void {
        const nextNum = this.rows.length + 1;
        const campus = DEMO_CAMPI[nextNum % DEMO_CAMPI.length].text;
        const coord = DEMO_USERS[nextNum % DEMO_USERS.length].name;
        const newCourse: IGridRow = {
            id: String(nextNum),
            guid: `course-${nextNum}`,
            open: true,
            nome: `Novo Curso Demonstrativo ${nextNum}`,
            area: 'Inovação',
            campus,
            modalidade: 'Presencial',
            turnoPadrao: 'Noturno',
            coordenador: coord,
            situacao: 'PLANEJADO',
            alunos: 120,
            mensalidade: 790.0,
            duracaoMeses: 24,
            inicioInscricoes: '10/03/2026',
            observacoes: '',
            ativo: true,
            comments: [{id: Date.now(), text: 'Recém-criado'}],
            turmas: buildLargeTurmasList(String(nextNum), `CUR${nextNum}`, 100),
        };
        this.rows = [newCourse, ...this.rows];
        this.pushLog('Curso (Principal)', newCourse['nome'], 'Novo Curso', 'id', newCourse['id']);
    }

    addTurmaToCourse(course: IGridRow): void {
        if (!course) return;
        const currentTurmas = Array.isArray(course['turmas']) ? course['turmas'] : [];
        const nextIdx = currentTurmas.length + 1;
        const newTurma: IGridRow = {
            id: `t-${course['id']}-${Date.now().toString().slice(-3)}`,
            turma: `${course['nome'].split(' ')[0]} - Turma ${nextIdx}`,
            professor: course['coordenador'] || DEMO_USERS[0].name,
            turno: course['turnoPadrao'] || 'Noturno',
            dataInicio: '16/03/2026',
            custoTurma: 12500,
            alunos: 25,
            vagas: 50,
            situacaoTurma: 'ATIVA',
            observacaoTurma: '',
            confirmada: true,
        };
        course['turmas'] = [...currentTurmas, newTurma];
        course.open = true;
        this.mainGrid()?.reloadSubGrid(course);
        this.pushLog('Turma (Sub-table)', newTurma['turma'], 'Nova Turma', 'turmas', newTurma['id']);
    }

    removeTurmaFromCourse(course: IGridRow, turma: IGridRow): void {
        if (!course || !turma) return;
        const currentTurmas = Array.isArray(course['turmas']) ? course['turmas'] : [];
        course['turmas'] = currentTurmas.filter((t: IGridRow) => t.id !== turma.id);
        this.mainGrid()?.reloadSubGrid(course);
        this.pushLog('Turma (Sub-table)', turma['turma'], 'Remover Turma', 'id', turma.id);
    }

    confirmAllClasses(course: IGridRow): void {
        if (!course || !Array.isArray(course['turmas'])) return;
        course['turmas'] = course['turmas'].map((t: IGridRow) => ({
            ...t,
            situacaoTurma: 'CONFIRMADA',
            confirmada: true,
        }));
        this.mainGrid()?.reloadSubGrid(course);
        this.pushLog('Turma (Sub-table)', course['nome'], 'Confirmar Todas', 'situacaoTurma', 'CONFIRMADA');
    }

    getCourseTotalStudents(course: IGridRow): number {
        if (!course || !Array.isArray(course['turmas'])) return 0;
        return course['turmas'].reduce((acc: number, t: IGridRow) => acc + (Number(t['alunos']) || 0), 0);
    }

    private readonly subSelections = new Map<string, Set<string>>();

    setSubSelectionVisible(event: Event): void {
        const visible = (event.target as HTMLInputElement).checked;
        this.showSubSelection.set(visible);
        if (!visible) {
            this.subSelections.clear();
            this.selectedSubIds.set(new Set());
        }
    }

    onSubSelectionChanged(event: IGridSubSelectionPayload): void {
        this.subSelections.set(String(event.parentRow?.id ?? event.parentRow?.guid ?? ''), new Set(event.selectedRows.map(row => String(row.id ?? row.guid))));
        this.selectedSubIds.set(new Set([...this.subSelections.values()].flatMap(ids => [...ids])));
    }

    clearLogs(): void {
        this.editLogs.set([]);
    }

    private pushLog(
        target: EditLogEntry['target'],
        rowLabel: string,
        columnText: string,
        field: string,
        value: unknown,
    ): void {
        const entry: EditLogEntry = {
            id: ++this.logSeq,
            time: new Date().toLocaleTimeString('pt-BR'),
            target,
            rowLabel: String(rowLabel || '-'),
            columnText: String(columnText || field || '-'),
            field: String(field || '-'),
            value: typeof value === 'object' ? JSON.stringify(value) : String(value ?? 'null'),
        };
        this.editLogs.update((list) => [entry, ...list.slice(0, 29)]);
    }
}
