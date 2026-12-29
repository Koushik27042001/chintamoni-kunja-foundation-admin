import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, X } from "lucide-react";
import { getGalleryAPI, INITIAL_GALLERY, SOCIAL_CATEGORIES } from "../services/api";

function PhotoViewer({ photo, onClose }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="photo-title"
      onCancel={onClose}
      onClick={event => { if (event.target === dialog.current) onClose(); }}
      className="m-auto w-[94vw] max-w-5xl overflow-y-auto rounded-2xl bg-[#2D1B14] text-[#FFF9ED] backdrop:bg-black/85"
    >
      <div className="relative">
        <button onClick={onClose} aria-label="Close photo" className="absolute right-3 top-3 rounded-full bg-black/70 p-2 text-white">
          <X size={22} />
        </button>
        <img src={photo.image} alt={photo.caption || photo.title} className="max-h-[70vh] w-full bg-black object-contain" />
        <div className="p-5">
          <h2 id="photo-title" className="font-serif text-2xl font-bold">{photo.title}</h2>
          <p className="mt-1 text-sm text-[#EDE0C9]">{photo.caption}</p>
        </div>
      </div>
    </dialog>
  );
}

export default function Gallery() {
  const [photos, setPhotos] = useState(INITIAL_GALLERY);
  const [category, setCategory] = useState("All");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let active = true;
    async function refresh() {
      const items = await getGalleryAPI().catch(() => INITIAL_GALLERY);
      if (active) {
        setPhotos(items.filter(item =>
          SOCIAL_CATEGORIES.includes(item.category) && item.image &&
          item.type !== "video" && !/\.mp4($|\?)/i.test(item.image)
        ));
      }
    }
    function onStorage(event) {
      if (event.key === "ckf_gallery" || event.key === "ckf_deleted_gallery_ids") refresh();
    }
    refresh();
    window.addEventListener("ckf_gallery_updated", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("ckf_gallery_updated", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#FFF9ED] text-[#39251D]">
      <header className="border-b-4 border-[#C59A52] bg-gradient-to-b from-[#39251D] via-[#4A2D23] to-[#39251D] px-5 py-16 text-center text-[#FFF9ED]">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E3B873]">Our Gallery &middot; {photos.length} photos</p>
        <h1 className="mt-4 font-serif text-4xl font-bold sm:text-6xl">Social Work in Pictures</h1>
        <p className="mx-auto mt-5 max-w-xl leading-relaxed text-[#EDE0C9]">
          From the blood donation camp to the student awards ceremony, these photographs show how the Foundation serves the community.
        </p>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div role="group" aria-label="Filter photos" className="flex flex-wrap justify-center gap-2">
          {["All", ...SOCIAL_CATEGORIES].map(name => (
            <button
              key={name}
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
              className="rounded-full border border-[#C59A52]/50 px-4 py-2 text-sm font-semibold text-[#78372B] hover:border-[#971515] aria-pressed:bg-[#971515] aria-pressed:text-white"
            >
              {name}
            </button>
          ))}
        </div>
        {SOCIAL_CATEGORIES.map(name => {
          if (category !== "All" && category !== name) return null;
          const group = photos.filter(photo => photo.category === name);
          return (
            <section key={name} className="my-12">
              <h2 className="mb-6 border-b border-[#C59A52]/40 pb-3 font-serif text-3xl font-bold text-[#78372B]">
                {name}
              </h2>
              {!group.length && <p>No photos in this category yet.</p>}
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {group.map(photo => (
                  <button
                    key={photo._id || photo.image}
                    onClick={() => setSelected(photo)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#C59A52]/40 bg-white text-left shadow-sm transition hover:shadow-lg"
                  >
                    <img
                      src={photo.preview || photo.image}
                      alt={photo.caption || photo.title}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[3/2] w-full bg-[#30221B] object-contain"
                    />
                    <span className="p-5">
                      <span className="block font-serif text-xl font-bold text-[#78372B] group-hover:text-[#971515]">{photo.title}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-[#54382B]">{photo.caption}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
        <div className="flex flex-wrap justify-between gap-4 border-t border-[#C59A52]/40 pt-6">
          <Link to="/" className="flex items-center gap-2 font-semibold text-[#78372B]"><ArrowLeft size={16} /> Back to Home</Link>
          <Link to="/donate" className="rounded-full bg-[#971515] px-6 py-3 text-sm font-semibold text-white">Support the Foundation</Link>
        </div>
      </div>
      {selected && <PhotoViewer photo={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
