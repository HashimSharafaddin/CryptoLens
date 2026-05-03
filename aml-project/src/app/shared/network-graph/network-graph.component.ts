import {
  Component,
  Input,
  Output,
  EventEmitter,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
} from '@angular/core';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

declare const cytoscape: any;

export interface GraphNode {
  id: string;
  label: string;
  type: string;
  risk?: number | null;
  amount_btc?: number | null;
}

export interface GraphEdge {
  from: string;
  to: string;
  amount_btc?: number;
  weight?: number;
}

@Component({
  selector: 'app-network-graph',
  standalone: true,
  imports: [TranslateModule],
  template: `
    <div class="graph-wrapper" #graphWrapper>
      <div class="graph-controls">
        <button (click)="fitGraph()" [title]="'GRAPH.FIT' | translate">
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/></svg>
        </button>
        <button (click)="zoomIn()" [title]="'GRAPH.ZOOM_IN' | translate">
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v12m6-6H6"/></svg>
        </button>
        <button (click)="zoomOut()" [title]="'GRAPH.ZOOM_OUT' | translate">
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 12H6"/></svg>
        </button>
      </div>

      <div class="graph-container" #graphContainer></div>

      <!-- Pivot Indicator -->
      @if (pivotLoading) {
        <div class="pivot-overlay">
          <div class="pivot-spinner"></div>
          <span>{{ 'GRAPH.PIVOTING' | translate }}</span>
        </div>
      }

      <!-- Legend -->
      <div class="graph-legend">
        <div class="legend-section">
          <span class="legend-heading">{{ 'GRAPH.LEGEND_RISK' | translate }}</span>
          <span class="legend-item"><span class="dot" style="background:#2ECC71"></span> {{ 'GRAPH.RISK_LOW' | translate }}</span>
          <span class="legend-item"><span class="dot" style="background:#E67E22"></span> {{ 'GRAPH.RISK_MEDIUM' | translate }}</span>
          <span class="legend-item"><span class="dot" style="background:#E74C3C"></span> {{ 'GRAPH.RISK_HIGH' | translate }}</span>
        </div>
        <div class="legend-divider"></div>
        <div class="legend-section">
          <span class="legend-heading">{{ 'GRAPH.LEGEND_TYPE' | translate }}</span>
          <span class="legend-item"><span class="dot dot-target"></span> {{ 'GRAPH.TARGET' | translate }}</span>
          <span class="legend-item"><span class="dot dot-input"></span> {{ 'GRAPH.INPUT' | translate }}</span>
          <span class="legend-item"><span class="dot dot-output"></span> {{ 'GRAPH.OUTPUT' | translate }}</span>
        </div>
        <div class="legend-divider"></div>
        <div class="legend-section">
          <span class="legend-heading">{{ 'GRAPH.LEGEND_SIZE' | translate }}</span>
          <span class="legend-hint">{{ 'GRAPH.SIZE_HINT' | translate }}</span>
        </div>
      </div>

      <!-- Tooltip -->
      <div class="graph-tooltip" #tooltip [style.display]="tooltipVisible ? 'block' : 'none'"
           [style.left.px]="tooltipX" [style.top.px]="tooltipY">
        <div class="tooltip-header">
          <span class="tooltip-badge" [style.background]="tooltipData.badgeColor">{{ tooltipData.badgeLabel }}</span>
        </div>
        <div class="tooltip-row"><span>{{ 'GRAPH.TT_TXID' | translate }}</span> <span class="mono">{{ tooltipData.id }}</span></div>
        @if (tooltipData.risk != null) {
          <div class="tooltip-row"><span>{{ 'GRAPH.TT_RISK' | translate }}</span> <span class="risk-val" [style.color]="riskColor(tooltipData.risk!)">{{ (tooltipData.risk! * 100).toFixed(1) }}%</span></div>
        }
        @if (tooltipData.amount != null) {
          <div class="tooltip-row"><span>{{ 'GRAPH.TT_VOLUME' | translate }}</span> <span class="amount">{{ tooltipData.amount!.toFixed(4) }} BTC</span></div>
        }
        @if (tooltipData.canPivot) {
          <div class="tooltip-pivot">{{ 'GRAPH.TT_PIVOT' | translate }}</div>
        }
      </div>
    </div>
  `,
  styles: [`
    .graph-wrapper {
      position: relative;
      width: 100%;
      border-radius: 12px;
      overflow: hidden;
      background: linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,41,59,0.8));
      border: 1px solid rgba(100,116,139,0.2);
    }
    .graph-container {
      width: 100%;
      height: 460px;
      cursor: grab;
    }
    .graph-container:active { cursor: grabbing; }

    /* ── Controls ── */
    .graph-controls {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 10;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .graph-controls button {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(30,41,59,0.9);
      border: 1px solid rgba(100,116,139,0.3);
      border-radius: 8px;
      color: #94a3b8;
      cursor: pointer;
      transition: all 0.2s;
    }
    .graph-controls button:hover {
      background: rgba(59,130,246,0.2);
      border-color: rgba(59,130,246,0.5);
      color: #60a5fa;
    }

    /* ── Legend ── */
    .graph-legend {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 16px;
      padding: 12px 20px;
      border-top: 1px solid rgba(100,116,139,0.15);
      flex-wrap: wrap;
      background: rgba(15,23,42,0.3);
    }
    .legend-section {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 2px 0;
    }
    .legend-heading {
      font-size: 10px;
      font-weight: 800;
      color: #7f8ea3;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin-right: 4px;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 10px;
      color: #cbd5e1;
      white-space: nowrap;
    }
    .legend-hint {
      font-size: 9px;
      color: #64748b;
      opacity: 0.8;
    }
    .legend-divider {
      width: 1px;
      height: 16px;
      background: rgba(100,116,139,0.2);
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .dot-target { background: #3b82f6; box-shadow: 0 0 6px #3b82f6; }
    .dot-input  { background: #8b5cf6; }
    .dot-output { background: #06b6d4; }

    /* ── Tooltip ── */
    .graph-tooltip {
      position: absolute;
      z-index: 20;
      background: rgba(15,23,42,0.97);
      border: 1px solid rgba(59,130,246,0.25);
      border-radius: 10px;
      padding: 12px 16px;
      pointer-events: none;
      backdrop-filter: blur(12px);
      min-width: 220px;
      box-shadow: 0 12px 40px rgba(0,0,0,0.5);
    }
    .tooltip-header {
      margin-bottom: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(100,116,139,0.15);
    }
    .tooltip-badge {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1px;
      padding: 3px 8px;
      border-radius: 4px;
      color: #fff;
    }
    .tooltip-row {
      font-size: 11px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 3px 0;
    }
    .tooltip-row .mono {
      font-family: 'Courier New', monospace;
      color: #cbd5e1;
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      direction: ltr;
    }
    .tooltip-row .risk-val { font-weight: 700; }
    .tooltip-row .amount {
      color: #34d399;
      font-weight: 700;
      font-family: 'Courier New', monospace;
    }
    .tooltip-pivot {
      margin-top: 8px;
      padding-top: 6px;
      border-top: 1px dashed rgba(59,130,246,0.2);
      font-size: 9px;
      color: #60a5fa;
      text-align: center;
      font-weight: 600;
      letter-spacing: 0.5px;
    }

    /* ── Pivot overlay ── */
    .pivot-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      background: rgba(15,23,42,0.85);
      z-index: 30;
      color: #93c5fd;
      font-size: 13px;
      font-weight: 600;
      backdrop-filter: blur(4px);
    }
    .pivot-spinner {
      width: 32px;
      height: 32px;
      border: 3px solid rgba(59,130,246,0.2);
      border-top-color: #3b82f6;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `],
})
export class NetworkGraphComponent implements AfterViewInit, OnDestroy, OnChanges {
  @Input() nodes: GraphNode[] = [];
  @Input() edges: GraphEdge[] = [];

  /** Emitted when the analyst double-clicks a neighbor node to pivot. */
  @Output() pivotRequested = new EventEmitter<string>();

  @ViewChild('graphContainer', { static: true }) containerRef!: ElementRef;
  @ViewChild('graphWrapper', { static: true }) wrapperRef!: ElementRef;

  tooltipVisible = false;
  tooltipX = 0;
  tooltipY = 0;
  tooltipData: {
    id: string;
    badgeLabel: string;
    badgeColor: string;
    risk: number | null;
    amount: number | null;
    canPivot: boolean;
  } = { id: '', badgeLabel: '', badgeColor: '#475569', risk: null, amount: null, canPivot: false };

  pivotLoading = false;

  private cy: any = null;
  private scriptLoaded = false;
  private translate: TranslateService;

  constructor(translate: TranslateService) {
    this.translate = translate;
  }

  ngAfterViewInit(): void {
    this.loadCytoscape().then(() => this.renderGraph());
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['nodes'] || changes['edges']) && this.scriptLoaded) {
      this.pivotLoading = false;
      this.renderGraph();
    }
  }

  ngOnDestroy(): void {
    this.cy?.destroy();
  }

  private loadCytoscape(): Promise<void> {
    if (typeof cytoscape !== 'undefined') {
      this.scriptLoaded = true;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/cytoscape@3.30.4/dist/cytoscape.min.js';
      script.onload = () => {
        this.scriptLoaded = true;
        resolve();
      };
      document.head.appendChild(script);
    });
  }

  private renderGraph(): void {
    if (!this.nodes.length) return;
    this.cy?.destroy();

    // Precompute max BTC volume for node size scaling
    const allAmounts = this.edges.map(e => e.amount_btc ?? 0);
    const maxBtc = Math.max(...allAmounts, 0.001); // prevent divide-by-zero

    // Build node-volume map: sum of all incoming + outgoing BTC per node
    const volumeMap = new Map<string, number>();
    for (const e of this.edges) {
      const amt = e.amount_btc ?? 0;
      volumeMap.set(e.from, (volumeMap.get(e.from) ?? 0) + amt);
      volumeMap.set(e.to, (volumeMap.get(e.to) ?? 0) + amt);
    }
    const maxVolume = Math.max(...volumeMap.values(), 0.001);

    const elements: any[] = [];

    // Add nodes with risk-based coloring and volume-based sizing
    for (const n of this.nodes) {
      const nodeVol = volumeMap.get(n.id) ?? 0;
      // Scale node size: 30 (min) to 65 (max) based on volume
      const baseSize = n.type === 'target' ? 50 : 30;
      const scaledSize = baseSize + (nodeVol / maxVolume) * 25;

      elements.push({
        data: {
          id: n.id,
          label: this.translateNodeLabel(n.label || n.id),
          fullId: n.id,
          type: n.type,
          risk: n.risk ?? null,
          volume: nodeVol,
          nodeSize: Math.round(scaledSize),
          nodeColor: this.riskNodeColor(n.risk),
          borderColor: this.riskBorderColor(n.risk, n.type),
        },
      });
    }

    // Add edges with attention-weighted thickness
    for (let i = 0; i < this.edges.length; i++) {
      const e = this.edges[i];
      const attnWeight = e.weight ?? 1;
      // Edge width: 1.5 (min) to 8 (max) based on weight
      const edgeWidth = Math.max(1.5, Math.min(8, 1.5 + (attnWeight / (maxBtc || 1)) * 6));

      elements.push({
        data: {
          id: `e${i}`,
          source: e.from,
          target: e.to,
          amount_btc: e.amount_btc ?? null,
          weight: attnWeight,
          edgeWidth,
          label: e.amount_btc ? `${e.amount_btc.toFixed(4)}` : '',
        },
      });
    }

    this.cy = cytoscape({
      container: this.containerRef.nativeElement,
      elements,
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      style: [
        // ─── Node base ───
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'font-size': '9px',
            'font-family': '"Inter", sans-serif',
            color: '#94a3b8',
            'text-valign': 'bottom',
            'text-margin-y': 8,
            width: 'data(nodeSize)',
            height: 'data(nodeSize)',
            'background-color': 'data(nodeColor)',
            'border-width': 2,
            'border-color': 'data(borderColor)',
            'text-outline-width': 2,
            'text-outline-color': '#0f172a',
            'transition-property': 'width height background-color border-color',
            'transition-duration': '0.3s',
          },
        },
        // Target node: enhanced glow
        {
          selector: 'node[type="target"]',
          style: {
            'border-width': 3,
            'font-size': '11px',
            'font-weight': 'bold',
            color: '#93c5fd',
            'background-opacity': 0.95,
            'shadow-blur': 25,
            'shadow-color': '#3b82f6',
            'shadow-opacity': 0.7,
            'shadow-offset-x': 0,
            'shadow-offset-y': 0,
          },
        },
        // Hovered node
        {
          selector: 'node:active',
          style: {
            'overlay-opacity': 0.08,
            'overlay-color': '#3b82f6',
          },
        },
        // ─── Edge style ───
        {
          selector: 'edge',
          style: {
            width: 'data(edgeWidth)',
            'line-color': 'rgba(100,116,139,0.35)',
            'target-arrow-color': 'rgba(100,116,139,0.55)',
            'target-arrow-shape': 'triangle',
            'arrow-scale': 1.2,
            'curve-style': 'bezier',
            label: 'data(label)',
            'font-size': '8px',
            'font-family': '"Courier New", monospace',
            color: '#34d399',
            'text-rotation': 'autorotate',
            'text-outline-width': 2,
            'text-outline-color': '#0f172a',
            'text-margin-y': -12,
            'transition-property': 'width line-color',
            'transition-duration': '0.3s',
          },
        },
        // Heavy edges (> 1 BTC)
        {
          selector: 'edge[amount_btc > 1]',
          style: {
            'line-color': 'rgba(52,211,153,0.25)',
            'target-arrow-color': 'rgba(52,211,153,0.45)',
          },
        },
        // Very heavy edges (> 10 BTC)
        {
          selector: 'edge[amount_btc > 10]',
          style: {
            'line-color': 'rgba(52,211,153,0.45)',
            'target-arrow-color': 'rgba(52,211,153,0.65)',
          },
        },
      ],
      layout: {
        name: 'concentric',
        concentric: (node: any) => (node.data('type') === 'target' ? 10 : 1),
        levelWidth: () => 1,
        minNodeSpacing: Math.max(55, 300 / Math.max(1, Math.sqrt(elements.length))),
        avoidOverlap: true,
        padding: 40,
        animate: true,
        animationDuration: 500,
      },
    });

    // ─── Tooltip on hover ───
    this.cy.on('mouseover', 'node', (evt: any) => {
      const node = evt.target;
      const pos = evt.renderedPosition;
      const type = node.data('type') ?? 'node';
      const isNeighbor = type !== 'target';

      this.tooltipData = {
        id: this.truncateId(node.data('fullId')),
        badgeLabel: this.translateNodeType(type),
        badgeColor: this.typeBadgeColor(type),
        risk: node.data('risk'),
        amount: node.data('volume') || null,
        canPivot: isNeighbor && (node.data('fullId')?.length === 64),
      };
      this.tooltipX = Math.min(pos.x + 20, this.wrapperRef.nativeElement.offsetWidth - 240);
      this.tooltipY = Math.max(pos.y - 10, 10);
      this.tooltipVisible = true;
    });

    this.cy.on('mouseover', 'edge', (evt: any) => {
      const edge = evt.target;
      const pos = evt.renderedPosition;

      this.tooltipData = {
        id: `${this.truncateId(edge.data('source'))} → ${this.truncateId(edge.data('target'))}`,
        badgeLabel: this.translate.instant('GRAPH.FLOW'),
        badgeColor: '#059669',
        risk: null,
        amount: edge.data('amount_btc'),
        canPivot: false,
      };
      this.tooltipX = Math.min(pos.x + 20, this.wrapperRef.nativeElement.offsetWidth - 240);
      this.tooltipY = Math.max(pos.y - 10, 10);
      this.tooltipVisible = true;
    });

    this.cy.on('mouseout', () => {
      this.tooltipVisible = false;
    });

    // ─── Double-click to pivot ───
    this.cy.on('dblclick', 'node', (evt: any) => {
      const node = evt.target;
      const nodeType = node.data('type');
      const fullId = node.data('fullId');

      // Only allow pivot on non-target nodes with 64-char hex TXIDs
      if (nodeType !== 'target' && fullId?.length === 64) {
        this.pivotLoading = true;
        this.pivotRequested.emit(fullId);
      }
    });
  }

  fitGraph(): void {
    this.cy?.fit(undefined, 40);
  }

  zoomIn(): void {
    if (this.cy) this.cy.zoom({ level: this.cy.zoom() * 1.3, renderedPosition: { x: this.containerRef.nativeElement.offsetWidth / 2, y: this.containerRef.nativeElement.offsetHeight / 2 } });
  }

  zoomOut(): void {
    if (this.cy) this.cy.zoom({ level: this.cy.zoom() * 0.7, renderedPosition: { x: this.containerRef.nativeElement.offsetWidth / 2, y: this.containerRef.nativeElement.offsetHeight / 2 } });
  }

  riskColor(risk: number): string {
    if (risk >= 0.7) return '#E74C3C';
    if (risk >= 0.3) return '#E67E22';
    return '#2ECC71';
  }

  private riskNodeColor(risk: number | null | undefined): string {
    if (risk == null) return '#475569';
    if (risk >= 0.7) return '#7f1d1d';
    if (risk >= 0.3) return '#78350f';
    return '#064e3b';
  }

  private riskBorderColor(risk: number | null | undefined, type: string): string {
    if (type === 'target') return '#3b82f6';
    if (risk == null) {
      if (type === 'input') return '#7c3aed';
      if (type === 'output') return '#06b6d4';
      return '#64748b';
    }
    if (risk >= 0.7) return '#E74C3C';
    if (risk >= 0.3) return '#E67E22';
    return '#2ECC71';
  }

  private typeBadgeColor(type: string): string {
    switch (type) {
      case 'target': return '#1e40af';
      case 'input': return '#5b21b6';
      case 'output': return '#0e7490';
      default: return '#475569';
    }
  }

  private translateNodeType(type: string): string {
    const key = `GRAPH.TYPE_${type.toUpperCase()}`;
    return this.translate.instant(key);
  }

  private translateNodeLabel(label: string): string {
    if (!label) return '';
    if (label.toLowerCase() === 'target') return this.translate.instant('GRAPH.TARGET');
    if (label.toLowerCase().startsWith('in')) {
      const num = label.match(/\d+/)?.[0] ?? '';
      return this.translate.instant('GRAPH.INPUT') + (num ? ` ${num}` : '');
    }
    if (label.toLowerCase().startsWith('out')) {
      const num = label.match(/\d+/)?.[0] ?? '';
      return this.translate.instant('GRAPH.OUTPUT') + (num ? ` ${num}` : '');
    }
    return this.truncateId(label);
  }

  private truncateId(id: string): string {
    if (!id) return '';
    return id.length > 14 ? id.slice(0, 8) + '…' + id.slice(-4) : id;
  }
}
