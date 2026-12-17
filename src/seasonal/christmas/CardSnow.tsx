import SnowLayer from "./SnowLayer";

interface CardSnowProps {
  /** Cards repeated for the endless scroll share an id, so their snow always matches. */
  id: string;
  seed: number;
  size: "xs" | "sm" | "lg";
  radiusClass: string;
}

/** Snow for one of the moving hero cards. */
const CardSnow = ({ id, seed, size, radiusClass }: CardSnowProps) => (
  <SnowLayer id={id} seed={seed} scale={size === "lg" ? 1 : 0.72} delay={0.5} radiusClass={radiusClass} />
);

export default CardSnow;
