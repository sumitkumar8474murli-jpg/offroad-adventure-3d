import * as CANNON from 'cannon-es';

/**
 * Manages the Cannon-es physics simulation, materials, and fixed-timestep updates.
 */
export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -11.5, 0),
    });

    // SAPBroadphase performs efficiently across terrain, ramps, and obstacles.
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    this.world.defaultContactMaterial.friction = 0.35;
    this.world.defaultContactMaterial.restitution = 0.05;

    this.fixedTimeStep = 1 / 60;
    this.maxSubSteps = 4;

    // Shared materials for terrain, ramps, wheels, and chassis
    this.materials = {
      ground: new CANNON.Material('ground'),
      ramp: new CANNON.Material('ramp'),
      rock: new CANNON.Material('rock'),
      wheel: new CANNON.Material('wheel'),
      chassis: new CANNON.Material('chassis'),
    };

    this._setupContactMaterials();
  }

  _setupContactMaterials() {
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.materials.wheel, this.materials.ground, {
        friction: 0.55,
        restitution: 0.0,
        contactEquationStiffness: 1e6,
        contactEquationRelaxation: 4,
      })
    );

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.materials.wheel, this.materials.ramp, {
        friction: 0.65,
        restitution: 0.0,
        contactEquationStiffness: 1e6,
        contactEquationRelaxation: 4,
      })
    );

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.materials.chassis, this.materials.ground, {
        friction: 0.25,
        restitution: 0.02,
      })
    );

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.materials.chassis, this.materials.rock, {
        friction: 0.34,
        restitution: 0.24,
        contactEquationStiffness: 1e7,
        contactEquationRelaxation: 3,
      })
    );
  }

  /**
   * Advances physics using fixed-timestep accumulation to remain stable across refresh rates.
   * @param {number} dt - Elapsed frame time in seconds.
   */
  step(dt) {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    this.world.step(this.fixedTimeStep, clampedDt, this.maxSubSteps);
  }

  addBody(body) {
    this.world.addBody(body);
  }

  removeBody(body) {
    this.world.removeBody(body);
  }
}
