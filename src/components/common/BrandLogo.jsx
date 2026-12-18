export default function BrandLogo({ className = 'h-10 w-10', imageClassName = '' }) {
  return (
    <img
      src="/assets/rentora-logo.png"
      alt=""
      aria-hidden="true"
      draggable="false"
      className={`shrink-0 object-contain ${className} ${imageClassName}`}
    />
  )
}
