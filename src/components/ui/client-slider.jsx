import { useEffect, useState } from "react";

export function ClientSlider(props) {
  const [Slider, setSlider] = useState(null);

  useEffect(() => {
    let alive = true;
    import("../interior/slider-detents").then((mod) => {
      if (alive) setSlider(() => mod.SliderDetents);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!Slider) return <div className="h-[74px]" aria-hidden />;
  return <Slider {...props} />;
}
