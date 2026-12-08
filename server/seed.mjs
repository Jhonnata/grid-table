import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pricingSeed} from './pricing-seed.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const target = resolve(process.env.GRID_DB_FILE || resolve(root, 'db.json'));
if (process.argv.includes('--if-missing')) {
  try {
    const existing = JSON.parse(await readFile(target, 'utf8'));
    let changed = false;
    for (const [key, value] of Object.entries({gridComments: [], gridActivities: [], ...pricingSeed()})) {
      if (existing[key] == null) {existing[key] = value; changed = true;}
      else if (!Array.isArray(existing[key])) throw new Error(`Coleção inválida: ${key}`);
    }
    // Older db.json files predate remote child rows. Add only the missing
    // collection; never replace existing class data in a developer's database.
    if (existing.classes == null) {
      if (!Array.isArray(existing.courses)) throw new Error('Coleção inválida: courses');
      existing.classes = existing.courses.slice(0, 100).flatMap(course =>
        Array.from({length: 25}, (_, index) => ({
          ...course,
          id: `${course.id}-${index + 1}`,
          courseId: course.id,
          name: `Turma ${String(index + 1).padStart(2, '0')} · ${course.name}`,
          comments: [],
        })),
      );
      changed = true;
    } else if (!Array.isArray(existing.classes)) {
      throw new Error('Coleção inválida: classes');
    }
    if (existing.modalities == null) {
      existing.modalities = ['Presencial', 'Hibrido', 'Digital-EAD'].map(id => ({id, name: id}));
      changed = true;
    } else if (!Array.isArray(existing.modalities)) {
      throw new Error('Coleção inválida: modalities');
    }
    if (existing.shifts == null) {
      existing.shifts = ['Matutino', 'Noturno'].map(id => ({id, name: id}));
      changed = true;
    } else if (!Array.isArray(existing.shifts)) {
      throw new Error('Coleção inválida: shifts');
    }
    for (const course of existing.pricingCourses) {
      if (!course.revision) {course.revision = 1; changed = true;}
      if (!course.status) {
        const offers = existing.pricingOffers.filter(offer => offer.courseId === course.id);
        course.status = offers.length && offers.every(offer => offer.status === 'published')
          ? 'published'
          : offers.some(offer => offer.status === 'in-progress' || offer.status === 'published')
            ? 'in-progress'
            : 'draft';
        changed = true;
      }
    }
    if (changed) {
      await writeFile(target, JSON.stringify(existing, null, 2));
    }
    console.log(`Using existing JSON Server data: ${target}`);
    process.exit(0);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
const count = Math.max(10, Math.min(100000, Number(process.env.GRID_ROWS ?? 1000)));
const statuses = ['ACTIVE', 'REVIEW', 'SUSPENDED', 'PLANNED'];
const names = ['ADS', 'Engenharia Civil', 'Administração', 'Direito', 'Ciência da Computação'];

const courses = Array.from({length: count}, (_, index) => ({
  id: String(index + 1),
  name: `${names[index % names.length]} · ${String(index + 1).padStart(5, '0')}`,
  campus: ['Chácara Santo Antônio', 'Paraíso', 'Tatuapé'][index % 3],
  status: statuses[index % statuses.length],
  ownerId: `u${(index % 5) + 1}`,
  installment: 500 + (index % 30) * 25,
  duration: [24, 36, 48, 60][index % 4],
  active: index % 4 !== 2,
  modality: ['Presencial', 'Hibrido', 'Digital-EAD'][index % 3],
  shift: ['Matutino', 'Noturno'][index % 2],
  startDate: '15/02/2026',
  notes: `Planejamento do curso ${index + 1}`,
  comments: [],
}));

// Children are loaded on demand, independently paginated by courseId.
const classes = courses.slice(0, 100).flatMap(course => Array.from({length: 25}, (_, index) => ({
  ...course, id: `${course.id}-${index + 1}`, courseId: course.id,
  name: `Turma ${String(index + 1).padStart(2, '0')} · ${course.name}`, comments: [],
})));
const modalities = ['Presencial', 'Hibrido', 'Digital-EAD'].map(id => ({id, name: id}));
const shifts = ['Matutino', 'Noturno'].map(id => ({id, name: id}));

const users = ['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Daniel Rocha', 'Eduarda Alves'].map((name, index) => ({
  id: `u${index + 1}`,
  name,
  email: `${name.toLowerCase().replaceAll(' ', '.')}@unip.br`,
}));

const statusLists = [{
  id: 'course-status',
  name: 'Situação do curso',
  status: [
    {guid: 'active', value: 'ACTIVE', text: 'Ativo', style: 'background-color: rgb(16, 185, 129);'},
    {guid: 'review', value: 'REVIEW', text: 'Em revisão', style: 'background-color: rgb(245, 158, 11);'},
    {guid: 'suspended', value: 'SUSPENDED', text: 'Suspenso', style: 'background-color: rgb(239, 68, 68);'},
    {guid: 'planned', value: 'PLANNED', text: 'Planejado', style: 'background-color: rgb(59, 130, 246);'},
  ],
}];

const definition = {
  id: 'courses',
  key: 'courses',
  version: 1,
  table: {theme: 'unip', appearance: 'grid', headerStyle: 'board', density: 'compact', pageSize: 20},
  catalogs: {
    users: {endpoint: 'http://localhost:3000/users'},
    modalities: {endpoint: 'http://localhost:3000/modalities'},
    shifts: {endpoint: 'http://localhost:3000/shifts'},
    courseStatuses: {
      endpoint: 'http://localhost:3000/statusLists/course-status',
      writeEndpoint: 'http://localhost:3000/statusLists/course-status',
      writeMethod: 'patch'
    },
  },
  columns: [
    {field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment', sticky: true, width: '50px'},
    {field: 'name', columnDef: 'name', text: 'Curso / Turma', type: 'text', editable: true, sort: true, sticky: true, width: '280px', options: {inline: true}},
    {field: 'campus', columnDef: 'campus', text: 'Campus', type: 'text', editable: true, width: '190px', options: {inline: true}},
    {field: 'ownerId', columnDef: 'owner', text: 'Responsável', type: 'person', editable: true, width: '190px', options: {catalog: 'users', valueField: 'id', labelField: 'name'}},
    {field: 'status', columnDef: 'status', text: 'Situação', type: 'status', editable: true, width: '150px', options: {catalog: 'courseStatuses', statusStorageKey: 'value', canEditStatusList: true}},
    {field: 'installment', columnDef: 'installment', text: 'Parcela', type: 'currency', editable: true, sort: true, width: '130px'},
    {field: 'duration', columnDef: 'duration', text: 'Duração', type: 'text', editable: true, align: 'right', width: '100px', options: {inline: true}},
    {field: 'active', columnDef: 'active', text: 'Ativo', type: 'switcher', editable: true, bulkUpdate: true, width: '100px'},
    {field: 'modality', columnDef: 'modality', text: 'Modalidade', type: 'select', editable: true, width: '160px', options: {catalog: 'modalities', inline: true, valueField: 'id', labelField: 'name'}},
    {field: 'shift', columnDef: 'shift', text: 'Turno', type: 'select2', editable: true, width: '150px', options: {catalog: 'shifts', valueField: 'id', labelField: 'name'}},
    {field: 'startDate', columnDef: 'startDate', text: 'Início', type: 'date', editable: true, width: '130px', options: {storageFormat: 'DD/MM/YYYY'}},
    {field: 'notes', columnDef: 'notes', text: 'Observações', type: 'textbox', editable: true, width: '220px'},
    // The host merges the executable valueGetter by columnDef.
    {field: 'total', columnDef: 'total', text: 'Total calculado', type: 'currency', width: '150px'},
    {field: 'id', columnDef: 'actions', text: 'Ações', type: 'text', width: '90px', resizable: false},
  ],
};
definition.subtable = {field: 'classes', columns: definition.columns.filter(column => column.columnDef !== 'actions'), rowSelection: true, comments: true};

const preferences = {id: 'demo-user__courses', version: 1, pageSize: 20, visibleColumns: definition.columns.map(column => column.columnDef)};
const bootstrap = {
  id: 'courses',
  definition,
  settings: definition.table,
  preferences,
  catalogs: {courseStatuses: statusLists[0], users, modalities, shifts},
  page: {items: courses.slice(0, 20), totalItems: courses.length},
};

await mkdir(dirname(target), {recursive: true});
await writeFile(target, JSON.stringify({courses, classes, users, modalities, shifts, statusLists, gridComments: [], gridActivities: [], gridDefinitions: [definition], gridPreferences: [preferences], gridBootstrap: [bootstrap], ...pricingSeed()}, null, 2));
console.log(`JSON Server seed written: ${target} (${courses.length} courses)`);
