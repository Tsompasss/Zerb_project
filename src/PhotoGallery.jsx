import { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

// Μικρογραφίες φωτογραφιών + προβολή σε πλήρη οθόνη με κλικ.
// paths: διαδρομές αρχείων, urls: { path: προσωρινός σύνδεσμος }
function PhotoGallery({ paths, urls, maxThumbs = 3, canDelete = false, onDelete }) {
  const [openIndex, setOpenIndex] = useState(null);
  const visible = paths.filter((p) => urls[p]);

  // Πλήκτρα: Esc κλείνει, βελάκια αλλάζουν φωτογραφία
  useEffect(() => {
    if (openIndex === null) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenIndex(null);
      if (e.key === 'ArrowRight') setOpenIndex((i) => (i + 1) % visible.length);
      if (e.key === 'ArrowLeft') setOpenIndex((i) => (i - 1 + visible.length) % visible.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openIndex, visible.length]);

  if (visible.length === 0) return null;

  const thumbs = visible.slice(0, maxThumbs);
  const hiddenCount = visible.length - thumbs.length;

  return (
    <>
      <div className="pg-thumbs">
        {thumbs.map((path, index) => {
          const showMore = hiddenCount > 0 && index === thumbs.length - 1;
          return (
            <div key={path} className="pg-thumb">
              <button type="button" className="pg-thumb-button" onClick={() => setOpenIndex(index)} title="Μεγέθυνση">
                <img src={urls[path]} alt={`Φωτογραφία ${index + 1}`} loading="lazy" />
                {showMore && <span className="pg-more">+{hiddenCount + 1}</span>}
              </button>
              {canDelete && !showMore && (
                <button type="button" className="pg-delete" title="Διαγραφή φωτογραφίας" onClick={() => onDelete(path)}>
                  <X size={12} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {openIndex !== null && (
        <div className="pg-lightbox" onClick={() => setOpenIndex(null)} role="dialog" aria-modal="true">
          <button type="button" className="pg-close" onClick={() => setOpenIndex(null)} title="Κλείσιμο">
            <X size={22} />
          </button>
          {visible.length > 1 && (
            <button
              type="button"
              className="pg-nav pg-prev"
              onClick={(e) => { e.stopPropagation(); setOpenIndex((i) => (i - 1 + visible.length) % visible.length); }}
              title="Προηγούμενη"
            >
              <ChevronLeft size={28} />
            </button>
          )}
          <img
            src={urls[visible[openIndex]]}
            alt={`Φωτογραφία ${openIndex + 1}`}
            onClick={(e) => e.stopPropagation()}
          />
          {visible.length > 1 && (
            <button
              type="button"
              className="pg-nav pg-next"
              onClick={(e) => { e.stopPropagation(); setOpenIndex((i) => (i + 1) % visible.length); }}
              title="Επόμενη"
            >
              <ChevronRight size={28} />
            </button>
          )}
          <div className="pg-counter">{openIndex + 1} / {visible.length}</div>
          {canDelete && (
            <button
              type="button"
              className="pg-lightbox-delete"
              onClick={(e) => {
                e.stopPropagation();
                const path = visible[openIndex];
                setOpenIndex(null);
                onDelete(path);
              }}
            >
              Διαγραφή φωτογραφίας
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default PhotoGallery;
