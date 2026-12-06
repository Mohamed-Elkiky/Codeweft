import { Handle, Position, type NodeProps } from "@xyflow/react";

import type { ClassFlowNode } from "../toFlow";

// Group box; its methods are separate nodes positioned inside it (see layout.ts)
export function ClassNode({ data }: NodeProps<ClassFlowNode>) {
    return (
        <div className="cw-class">
            <Handle type="target" position={Position.Left} isConnectable={false} />
            <div className="cw-class__header">
                <span className="cw-node__badge">class</span>
                <span className="cw-node__name" title={data.name}>
                    {data.name}
                </span>
            </div>
            <Handle type="source" position={Position.Right} isConnectable={false} />
        </div>
    );
}