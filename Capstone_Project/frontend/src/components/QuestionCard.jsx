import React from 'react';

export default function QuestionCard({ index, total, question, options, selected, onSelect }) {
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>
        Q{index + 1}/{total}: {question}
      </div>
      <div className="row">
        {options?.map((opt) => (
          <button
            key={opt}
            onClick={() => onSelect(opt)}
            className={`option ${selected === opt ? 'selected' : ''}`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
