/**
 * Trackpad pinch-to-zoom for Swiper's zoom module.
 *
 * Swiper only reads touch pinches from pointer events. A trackpad pinch on a
 * Mac never produces those: Chrome, Firefox and Edge send `wheel` events with
 * `ctrlKey` set, Safari sends its own `gesturestart`/`gesturechange`/
 * `gestureend` events. This adapter maps both onto the zoom control and keeps
 * the browser from zooming the whole page instead.
 */

/** The part of Swiper's `swiper.zoom` API this adapter drives. */
export interface ZoomControl {
	scale: number;
	in(ratio: number): void;
	out(): void;
}

export interface TrackpadZoomOptions {
	maxRatio: number;
	minRatio?: number;
}

/** Safari's non-standard GestureEvent (only the field we read). */
interface GestureEvent extends Event {
	scale: number;
}

// How strongly one wheel delta unit changes the scale.
const WHEEL_ZOOM_SPEED = 0.01;

/**
 * Listen for trackpad pinches on `target` and apply them to the zoom control
 * returned by `getZoom` (read on every event, so it may change or be missing).
 *
 * @returns cleanup that removes all listeners
 */
export function attachTrackpadZoom(
	target: HTMLElement,
	getZoom: () => ZoomControl | undefined,
	{ maxRatio, minRatio = 1 }: TrackpadZoomOptions
): () => void {
	let gestureActive = false;
	let gestureStartScale = 1;

	function applyScale(zoom: ZoomControl, scale: number): void {
		const clamped = Math.min(Math.max(scale, minRatio), maxRatio);
		if (clamped <= minRatio) {
			if (zoom.scale !== minRatio) zoom.out();
		} else if (clamped !== zoom.scale) {
			// zoom.in(ratio) on an unzoomed slide has no stored pan position and
			// shifts the image towards a corner. zoom.in(minRatio) first stores a
			// centred position that the following step scales from.
			if (zoom.scale <= minRatio) zoom.in(minRatio);
			zoom.in(clamped);
		}
	}

	function handleWheel(event: WheelEvent): void {
		// Without ctrlKey it is ordinary scrolling; Safari reports pinches as gestures.
		if (!event.ctrlKey || gestureActive) return;
		const zoom = getZoom();
		if (!zoom) return;
		event.preventDefault();
		applyScale(zoom, zoom.scale * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED));
	}

	function handleGestureStart(event: Event): void {
		event.preventDefault();
		gestureActive = true;
		gestureStartScale = getZoom()?.scale ?? minRatio;
	}

	function handleGestureChange(event: Event): void {
		event.preventDefault();
		const zoom = getZoom();
		if (!zoom) return;
		applyScale(zoom, gestureStartScale * (event as GestureEvent).scale);
	}

	function handleGestureEnd(event: Event): void {
		event.preventDefault();
		gestureActive = false;
	}

	target.addEventListener('wheel', handleWheel, { passive: false });
	target.addEventListener('gesturestart', handleGestureStart);
	target.addEventListener('gesturechange', handleGestureChange);
	target.addEventListener('gestureend', handleGestureEnd);

	return () => {
		target.removeEventListener('wheel', handleWheel);
		target.removeEventListener('gesturestart', handleGestureStart);
		target.removeEventListener('gesturechange', handleGestureChange);
		target.removeEventListener('gestureend', handleGestureEnd);
	};
}
