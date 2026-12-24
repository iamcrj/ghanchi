import { useState } from "react";

export default function PreviewList({ items, size = 5, children }) {
  const [limit, setLimit] = useState(size);
  const remaining = items.length - limit;
  return <>
    {items.slice(0, limit).map(children)}
    {items.length > size && <div className="preview-controls">
      {remaining > 0 && <button type="button" onClick={() => setLimit(limit + size)}>
        Show {Math.min(size, remaining)} more
      </button>}
      {limit > size && <button type="button" onClick={() => setLimit(size)}>Show less</button>}
    </div>}
  </>;
}
