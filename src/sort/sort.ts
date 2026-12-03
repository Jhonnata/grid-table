import {
  booleanAttribute,
  Directive,
  EventEmitter, Inject,
  InjectionToken,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output
} from "@angular/core";
import {Observable, ReplaySubject, Subject} from "rxjs";
import {getSortDuplicateSortableIdError, getSortInvalidDirectionError} from "./sort-erros";
import {BooleanInput, coerceBooleanProperty} from "@angular/cdk/coercion";

export type SortDirection = 'asc' | 'desc' | '';
export type SortHeaderArrowPosition = 'before' | 'after';

export interface NySortable {
  id: string;
  start: SortDirection;
  disableClear: boolean;
}

export interface NSort {
  active: string;
  direction: SortDirection;
}

export interface NySortDefaultOptions {
  disableClear?: boolean;
  arrowPosition?: SortHeaderArrowPosition;
}

export const NY_SORT_DEFAULT_OPTIONS = new InjectionToken<NySortDefaultOptions>('NY_SORT_DEFAULT_OPTIONS');

@Directive({
  selector: '[nySort]',
  exportAs: 'nySort',
  host: {
    'class': 'ny-sort',
  }
})
export class NySort implements OnChanges, OnDestroy, OnInit {

  private _initializedStream = new ReplaySubject<void>(1);
  sortables = new Map<string, NySortable>();
  readonly _stateChanges = new Subject<void>();
  @Input('nySortActive') active?: string;
  @Input('nySortStart') start: string = 'asc';

  @Input('nySortDirection')
  get direction(): SortDirection {
    return this._direction;
  }

  set direction(direction: SortDirection) {
    if (direction && direction !== 'asc' && direction !== 'desc') {
      throw getSortInvalidDirectionError(direction);
    }
    this._direction = direction;
  }

  private _direction: SortDirection = '';

  @Input('nySortDisableClear')
  get disableClear(): boolean {
    return this._disableClear;
  }

  set disableClear(v: BooleanInput) {
    this._disableClear = coerceBooleanProperty(v);
  }

  @Input({alias: 'nySortDisabled', transform: booleanAttribute})
  disabled: boolean = false;

  private _disableClear: boolean = false;

  /** Event emitted when the user changes either the active sort or sort direction. */
  @Output('nySortChange') readonly sortChange: EventEmitter<NSort> = new EventEmitter<NSort>();

  initialized: Observable<void> = this._initializedStream;

  constructor(@Optional() @Inject(NY_SORT_DEFAULT_OPTIONS) private _defaultOptions?: NySortDefaultOptions) {

  }

  register(sortable: NySortable) {
    if (this.sortables.has(sortable.id)) {
      throw getSortDuplicateSortableIdError(sortable.id);
    }
    this.sortables.set(sortable.id, sortable);
  }

  deregister(sortable: NySortable) {
    this.sortables.delete(sortable.id);
  }

  sort(sortable: NySortable) {
    if (this.active != sortable.id) {
      this.active = sortable.id;
      // @ts-ignore
      this.direction = sortable.start ? sortable.start : this.start;
    } else {
      this.direction = this.getNextSortDirection(sortable);
    }
    this.sortChange.emit({active: this.active, direction: this.direction});
  }

  getNextSortDirection(sortable: NySortable) {
    if (!sortable) {
      return '';
    }
    const disableClear = sortable?.disableClear ?? !!this._defaultOptions?.disableClear;
    let sortDirectionCycle = getSortDirectionCycle(sortable.start || this.start, disableClear);
    let nextDirectionIndex = sortDirectionCycle.indexOf(this.direction) + 1;
    if (nextDirectionIndex >= sortDirectionCycle.length) {
      nextDirectionIndex = 0;
    }
    return sortDirectionCycle[nextDirectionIndex];
  }

  ngOnInit() {
    this._initializedStream.next();
  }

  ngOnChanges() {
    this._stateChanges.next();
  }

  ngOnDestroy() {
    this._stateChanges.complete();
  }
}

function getSortDirectionCycle(start: SortDirection | string, disableClear: boolean): SortDirection[] {
  let sortOrder: SortDirection[] = ['asc', 'desc'];
  if (start == 'desc') {
    sortOrder.reverse();
  }
  if (!disableClear) {
    sortOrder.push('');
  }
  return sortOrder;
}
