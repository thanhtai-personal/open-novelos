import { reviewsService } from "@/modules/reviews/services/reviews.service";

export function useOutlineRefinementChildren() {
  return reviewsService.outlineRefinementChildren;
}
