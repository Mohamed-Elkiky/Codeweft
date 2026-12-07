import { Handle, Position, type NodeProps } from "@xyflow/react";

import type { FunctionFlowNode } from "../toFlow";

//Used for both functions and methods; only the badge and border colour differ
export function FunctionNode({ data }: NodeProps<FunctionFlowNode>) {
    return (
        <div className={`cw-node cw-node--${data.kind}`}>
            <Handle type="target" position={Position.Left} isConnectable={false} />
            <span className="cw-node__name" title={data.name}>
                {data.name}
            </span>
            {data.isAsync && <span className="cw-node__badge">async</span>}
            <span className="cw-node__badge">{data.kind === "method" ? "method" : "fn"}</span>
            <Handle type="source" position={Position.Right} isConnectable={false} />
        </div>
    );
}