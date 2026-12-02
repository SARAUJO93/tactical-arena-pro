import { describe, expect, it } from 'vitest';
import { calculateFallbackDamage, calculateSoftRepulsion, composeSteeringVector, interpolatePosition, interpolateVictoryCamera, limitSeparationVector } from './Simulation';

describe('Simulation resilience', () => {
  it('normaliza daño invalido sin producir valores negativos o infinitos', () => {
    expect(calculateFallbackDamage(-10, 1, false)).toBe(0);
    expect(calculateFallbackDamage(Infinity, 1, false)).toBe(0);
    expect(calculateFallbackDamage(25, Infinity, false)).toBe(0);
  });

  it('aplica multiplicador y frenesí de forma determinista', () => {
    expect(calculateFallbackDamage(20, 1.5, false)).toBe(30);
    expect(calculateFallbackDamage(20, 1.5, true)).toBe(60);
  });

  it('acepta daño normal en frenesí sin duplicarlo por defecto', () => {
    expect(calculateFallbackDamage(11, 1, false)).toBe(11);
  });

  it('separa unidades solapadas y mantiene avance hacia el objetivo',()=>{
    const p=calculateSoftRepulsion(0,0,16,Math.PI/4); expect(Math.hypot(p.x,p.y)).toBeCloseTo(0.75);
    const v=limitSeparationVector(3,4,2); expect(Math.hypot(v.x,v.y)).toBeCloseTo(2);
    expect(composeSteeringVector(0,1,1,0,-100).y).toBeGreaterThanOrEqual(0.65);
  });
  it('interpola posiciones entre pasos de física sin modificar la simulación', () => {
    expect(interpolatePosition(10, 20, 0)).toBe(10);
    expect(interpolatePosition(10, 20, 0.5)).toBe(15);
    expect(interpolatePosition(10, 20, 1)).toBe(20);
    expect(interpolatePosition(10, 20, 2)).toBe(20);
  });

  it('interpola la cámara de victoria hacia el zoom out', () => {
    const zoomed = interpolateVictoryCamera(1, 0.86, 60);
    expect(zoomed).toBeLessThan(1);
    expect(zoomed).toBeGreaterThanOrEqual(0.86);
  });
});
