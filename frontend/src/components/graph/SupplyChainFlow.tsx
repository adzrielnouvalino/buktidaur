import React, { useMemo } from 'react';
import {
  Background,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { formatKg, roleTierLabel } from '../../lib/format';
import type { BatchCycleItem, FlowGraphEdge, FlowGraphNode, MassBalanceViolation } from '../../types';

interface PartyNodeData extends Record<string, unknown> {
  label: string;
  tier: string;
  region?: string;
  hasViolation: boolean;
  excessKg?: number;
  inCycle: boolean;
  selected: boolean;
}

function PartyFlowNode({ data }: NodeProps<Node<PartyNodeData>>) {
  const isViolation = data.hasViolation;
  const isSelected = data.selected;

  return (
    <div
      className={`relative rounded-2xl px-4 py-2.5 min-w-[178px] max-w-[205px] transition-all cursor-pointer ${
        isViolation
          ? 'bg-[#145338] text-white border-2 border-[#C0392B] shadow-md'
          : isSelected
          ? 'bg-[#145338] text-white border-2 border-[#145338] shadow-md'
          : data.inCycle
          ? 'bg-[#FEF6F5] text-[#141A16] border border-[#E5A39E]'
          : 'bg-[#F2F4F2] text-[#161E19] border border-[#E2E7E3] hover:border-[#145338]/50'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !bg-[#9AB5A5] !border-0 !opacity-0"
      />
      <div className="text-[12.5px] font-bold leading-snug truncate">{data.label}</div>
      <div
        className={`mt-0.5 text-[11px] font-medium flex items-center justify-between gap-2 ${
          isViolation
            ? 'text-[#F8B4AE]'
            : isSelected
            ? 'text-[#A8DEC2]'
            : 'text-[#738077]'
        }`}
      >
        <span>{isViolation ? 'Defisit F4' : data.tier}</span>
        {isViolation && data.excessKg ? (
          <span className="font-semibold">+{Math.round(data.excessKg)} kg</span>
        ) : data.region ? (
          <span className="truncate opacity-80">{data.region}</span>
        ) : null}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-[#9AB5A5] !border-0 !opacity-0"
      />
    </div>
  );
}

const nodeTypes = {
  partyNode: PartyFlowNode,
};

interface SupplyChainFlowProps {
  nodesData: FlowGraphNode[];
  edgesData: FlowGraphEdge[];
  violations: MassBalanceViolation[];
  cycles: BatchCycleItem[];
  highlightCycles?: boolean;
  selectedPartyId?: string | null;
  onSelectParty?: (partyId: string) => void;
  heightClass?: string;
}

export function SupplyChainFlow({
  nodesData,
  edgesData,
  violations,
  cycles,
  highlightCycles = true,
  selectedPartyId,
  onSelectParty,
  heightClass = 'h-[315px]',
}: SupplyChainFlowProps) {
  const violationByParty = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of violations) {
      map.set(v.party_id, (map.get(v.party_id) || 0) + v.excess_kg);
    }
    return map;
  }, [violations]);

  const cycleEdgeKeys = useMemo(() => {
    const keys = new Set<string>();
    const nodeIds = new Set<string>();
    for (const c of cycles) {
      const list = c.cycle || [];
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        const v = list[(i + 1) % list.length];
        keys.add(`${u}->${v}`);
        nodeIds.add(u);
      }
    }
    return { keys, nodeIds };
  }, [cycles]);

  const { nodes, edges } = useMemo(() => {
    const hulu = nodesData.filter((n) => n.role === 'TPS3R');
    const tengah = nodesData.filter((n) => n.role === 'PENGEPUL');
    const hilir = nodesData.filter(
      (n) => n.role === 'DAUR_ULANG' || n.role === 'BRAND' || (!n.role && true)
    );
    const others = nodesData.filter(
      (n) => !hulu.includes(n) && !tengah.includes(n) && !hilir.includes(n) && n.role !== 'REGULATOR'
    );
    const col3 = [...hilir.filter((n) => n.role !== 'REGULATOR'), ...others];

    const buildCol = (items: FlowGraphNode[], x: number, yOffset = 20, yGap = 92): Node<PartyNodeData>[] =>
      items.map((item, idx) => ({
        id: item.id,
        type: 'partyNode',
        position: { x, y: yOffset + idx * yGap },
        data: {
          label: item.name || item.id,
          tier: roleTierLabel(item.role),
          region: item.region,
          hasViolation: violationByParty.has(item.id),
          excessKg: violationByParty.get(item.id),
          inCycle: highlightCycles && cycleEdgeKeys.nodeIds.has(item.id),
          selected: selectedPartyId === item.id,
        },
      }));

    const rfNodes: Node<PartyNodeData>[] = [
      ...buildCol(hulu, 16, 18, 92),
      ...buildCol(tengah, 275, 18, 92),
      ...buildCol(col3, 535, 52, 100),
    ];

    const visibleIds = new Set(rfNodes.map((n) => n.id));
    const rfEdges: Edge[] = edgesData
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e, i) => {
        const isCycleEdge = highlightCycles && cycleEdgeKeys.keys.has(`${e.source}->${e.target}`);
        const strokeWidth = isCycleEdge
          ? 2.2
          : Math.min(6, Math.max(2, Math.round(e.sent_kg / 320)));

        return {
          id: `edge-${e.source}-${e.target}-${i}`,
          source: e.source,
          target: e.target,
          animated: isCycleEdge,
          label: isCycleEdge ? formatKg(e.sent_kg, 0) : undefined,
          labelStyle: { fill: '#B42318', fontWeight: 700, fontSize: 11 },
          labelBgStyle: { fill: '#FFF5F5', fillOpacity: 0.9 },
          style: isCycleEdge
            ? {
                stroke: '#C0392B',
                strokeWidth,
                strokeDasharray: '6 4',
              }
            : {
                stroke: '#C5D8CD',
                strokeWidth,
              },
          markerEnd: isCycleEdge
            ? {
                type: MarkerType.ArrowClosed,
                color: '#C0392B',
                width: 16,
                height: 16,
              }
            : undefined,
        };
      });

    return { nodes: rfNodes, edges: rfEdges };
  }, [nodesData, edgesData, violationByParty, cycleEdgeKeys, highlightCycles, selectedPartyId]);

  if (nodes.length === 0) {
    return (
      <div className={`${heightClass} flex items-center justify-center rounded-2xl bg-[#F8FAF8] text-xs text-[#6F7C73]`}>
        Belum ada aliran material tercatat di ledger.
      </div>
    );
  }

  return (
    <div className={`${heightClass} w-full rounded-2xl bg-white overflow-hidden`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.14 }}
        minZoom={0.55}
        maxZoom={1.5}
        nodesDraggable={false}
        nodesConnectable={false}
        onNodeClick={(_, node) => onSelectParty?.(node.id)}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#EDF1EE" gap={22} size={1} />
      </ReactFlow>
    </div>
  );
}
