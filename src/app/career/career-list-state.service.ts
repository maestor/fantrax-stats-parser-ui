import { Injectable } from '@angular/core';
import type { VirtualTableBrowseState } from '@shared/stats-table/virtual-table.component';

export type CareerListKind = 'players' | 'goalies';

@Injectable({ providedIn: 'root' })
export class CareerListStateService {
  private readonly states = new Map<CareerListKind, VirtualTableBrowseState>();
  save(kind: CareerListKind, state: VirtualTableBrowseState): void {
    this.states.set(kind, state);
  }
  restore(kind: CareerListKind): VirtualTableBrowseState | null {
    return this.states.get(kind) ?? null;
  }
}
