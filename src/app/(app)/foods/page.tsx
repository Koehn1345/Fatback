import { FoodList } from "@/components/food-list";
import { requireAuth } from "@/lib/auth";
import { getFoods } from "@/lib/data";

export default async function FoodsPage() {
  await requireAuth();
  return <FoodList foods={await getFoods()} />;
}
