import {FactoryProvider, Injectable, OnDestroy, Optional, SkipSelf} from "@angular/core";
import {Observable, Subject} from "rxjs";
import {ExtractTypeFromSelection, GridEditCellSelectionModelChange} from "./grid-edit-cell-config";

@Injectable()
export abstract class GridEditCellSelectionModel<S, D = ExtractTypeFromSelection<S>> implements OnDestroy {
    private readonly _selectionChanged = new Subject<GridEditCellSelectionModelChange<any>>();
    selectionChanged: Observable<GridEditCellSelectionModelChange<any>> = this._selectionChanged;

    protected constructor(readonly selection: S) {
        this.selection = selection;
    }

    updateSelection(value: S, source: unknown) {
        const oldValue = (this as { selection: S }).selection;
        (this as { selection: S }).selection = value;
        this._selectionChanged.next({selection: value, source, oldValue});
    }

    ngOnDestroy() {
        this._selectionChanged.complete();
    }
    abstract add(value: any): void;

    abstract isValid(): boolean;

    abstract isComplete(): boolean;

    abstract clone(): GridEditCellSelectionModel<S>;
}

@Injectable()
export class GridEditCellSelection<D> extends GridEditCellSelectionModel<D | null, D> {

    constructor() {
        super(null);
    }

    add(value: D | null): void {
        super.updateSelection(value, this);
    }

    isValid(): boolean {
        return this.selection != null;
    }

    isComplete(): boolean {
        return this.selection != null;
    }

    clone() {
        const clone = new GridEditCellSelection<D>()
        clone.updateSelection(this.selection, this);
        return clone;
    }
}

export function GRID_EDIT_CELL_SELECTION_MODEL_FACTORY(parent:GridEditCellSelection<unknown>) {
  return parent || new GridEditCellSelection<unknown>();
}

export const GRID_EDIT_CELL_SELECTION_MODEL_PROVIDER: FactoryProvider = {
    provide: GridEditCellSelectionModel,
    deps: [[new Optional(), new SkipSelf(), GridEditCellSelectionModel]],
    useFactory: GRID_EDIT_CELL_SELECTION_MODEL_FACTORY
}

