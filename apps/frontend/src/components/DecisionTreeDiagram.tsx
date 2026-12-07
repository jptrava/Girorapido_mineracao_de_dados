import type { DecisionTreeNode } from '../types';

function classColor(cls: string): string {
  if (cls === 'Rápido') return 'tree-badge--fast';
  if (cls === 'Normal') return 'tree-badge--normal';
  return 'tree-badge--slow';
}

interface TreeNodeViewProps {
  node: DecisionTreeNode;
  highlightedPath: Set<number>;
  branchCondition?: string;
}

function TreeNodeView({ node, highlightedPath, branchCondition }: TreeNodeViewProps) {
  const isHighlighted = highlightedPath.has(node.id);

  return (
    <div className="tree-branch">
      {branchCondition && (
        <div className={`tree-edge-label ${isHighlighted ? 'tree-edge-label--hot' : ''}`}>
          {branchCondition}
        </div>
      )}

      <div
        className={`tree-node ${node.isLeaf ? 'tree-node--leaf' : 'tree-node--split'} ${
          isHighlighted ? 'tree-node--hot' : ''
        }`}
      >
        {node.isLeaf ? (
          <>
            <div className={`tree-badge ${classColor(node.predictedClass)}`}>
              Giro {node.predictedClass}
            </div>
            <div className="tree-node__meta">
              <strong>{node.confidencePercent}%</strong> de certeza · {node.samples} carros
            </div>
            <div className="tree-node__counts">
              R:{node.classCounts['Rápido'] ?? 0} · N:{node.classCounts['Normal'] ?? 0} · L:{node.classCounts['Lento'] ?? 0}
            </div>
          </>
        ) : (
          <>
            <div className="tree-node__question">{node.featureLabel}?</div>
            <div className="tree-node__meta">
              {node.samples} carros · Gini {node.gini.toFixed(2)}
            </div>
            <div className={`tree-badge tree-badge--subtle ${classColor(node.predictedClass)}`}>
              Maioria: {node.predictedClass} ({node.confidencePercent}%)
            </div>
          </>
        )}
      </div>

      {!node.isLeaf && node.left && node.right && (
        <div className="tree-children">
          <TreeNodeView
            node={node.left}
            highlightedPath={highlightedPath}
            branchCondition={node.leftLabel}
          />
          <TreeNodeView
            node={node.right}
            highlightedPath={highlightedPath}
            branchCondition={node.rightLabel}
          />
        </div>
      )}
    </div>
  );
}

export default function DecisionTreeDiagram({
  root,
  pathNodeIds = [],
}: {
  root: DecisionTreeNode;
  pathNodeIds?: number[];
}) {
  const highlighted = new Set(pathNodeIds);
  return (
    <div className="tree-scroll">
      <div className="tree-canvas">
        <TreeNodeView node={root} highlightedPath={highlighted} />
      </div>
    </div>
  );
}
