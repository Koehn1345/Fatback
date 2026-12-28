"use client";

import { useOptimistic, useState } from "react";
import { setFavorite } from "@/app/actions";
import type { Food } from "@/lib/data";
import { IconButton } from "./sheet";
import { useAction } from "./toast";

export function FavoriteButton({ food }: { food: Food }) {
  const { run } = useAction();
  const [saved, setSaved] = useState(food.isFavorite);
  const [shown, show] = useOptimistic(saved);
  return (
    <IconButton
      label="Favorite"
      icon="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"
      pressed={shown}
      onClick={() =>
        run(async () => {
          show(!shown);
          return setFavorite({ id: food.id, isFavorite: !shown });
        }, () => setSaved(!shown))
      }
    />
  );
}
