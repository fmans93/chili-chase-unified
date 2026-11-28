// Extracted from Game7. The state machine and character geometry are preserved.
import * as THREE from 'three';
export function createNPCSystem({getPlayerPosition,enemyShoot,randomGroundPoint}) {
function createHuman(type){

    const root=new THREE.Group();

    const skinColors=[
        0xd49b75,
        0xb97954,
        0x8d583d,
        0x6b402e
    ];

    const skin=
        new THREE.MeshStandardMaterial({
            color:
                skinColors[
                    Math.floor(
                        Math.random()
                        *skinColors.length
                    )
                ],
            roughness:.78
        });

    let shirtColor=0x493125;

    if(type==="civilian")
        shirtColor=0x31556a;

    if(type==="heavy")
        shirtColor=0x55181b;

    const shirt=
        new THREE.MeshStandardMaterial({
            color:shirtColor,
            roughness:.72
        });

    const pants=
        new THREE.MeshStandardMaterial({
            color:
                type==="heavy"
                ?0x18191b
                :0x252a30,
            roughness:.8
        });

    const leather=
        new THREE.MeshStandardMaterial({
            color:0x25150d,
            roughness:.75
        });

    const metal=
        new THREE.MeshStandardMaterial({
            color:0x43484c,
            metalness:.8,
            roughness:.3
        });


    /* =============================
       HIPS
    ============================= */

    const hips=
        new THREE.Mesh(
            new THREE.BoxGeometry(
                .48,
                .28,
                .30
            ),
            pants
        );

    hips.position.y=.93;

    root.add(hips);


    /* =============================
       TORSO
    ============================= */

    const torso=
        new THREE.Mesh(
            new THREE.CapsuleGeometry(
                .27,
                .55,
                8,
                16
            ),
            shirt
        );

    torso.position.y=1.43;

    torso.scale.set(
        1.18,
        1,
        .72
    );

    root.add(torso);


    /* =============================
       NECK
    ============================= */

    const neck=
        new THREE.Mesh(
            new THREE.CylinderGeometry(
                .09,
                .105,
                .16,
                12
            ),
            skin
        );

    neck.position.y=1.87;

    root.add(neck);


    /* =============================
       HEAD
    ============================= */

    const head=
        new THREE.Mesh(
            new THREE.SphereGeometry(
                .205,
                22,
                18
            ),
            skin
        );

    head.scale.set(
        .88,
        1.08,
        .9
    );

    head.position.y=2.07;

    root.add(head);


    /* =============================
       NOSE
    ============================= */

    const nose=
        new THREE.Mesh(
            new THREE.ConeGeometry(
                .035,
                .10,
                8
            ),
            skin
        );

    nose.rotation.x=
        Math.PI/2;

    nose.position.set(
        0,
        2.07,
        .195
    );

    root.add(nose);


    /* =============================
       EYES
    ============================= */

    const eyeMat=
        new THREE.MeshBasicMaterial({
            color:0x151515
        });

    for(const x of [-.07,.07]){

        const eye=
            new THREE.Mesh(
                new THREE.SphereGeometry(
                    .016,
                    8,
                    8
                ),
                eyeMat
            );

        eye.position.set(
            x,
            2.105,
            .185
        );

        root.add(eye);
    }


    /* =============================
       HAT
    ============================= */

    const brim=
        new THREE.Mesh(
            new THREE.CylinderGeometry(
                .36,
                .36,
                .035,
                24
            ),
            leather
        );

    brim.position.y=2.28;

    root.add(brim);

    const hatTop=
        new THREE.Mesh(
            new THREE.CylinderGeometry(
                .17,
                .225,
                .27,
                20
            ),
            leather
        );

    hatTop.position.y=2.42;

    root.add(hatTop);


    /* =============================
       SHOULDERS
    ============================= */

    for(const x of [-.35,.35]){

        const shoulder=
            new THREE.Mesh(
                new THREE.SphereGeometry(
                    .135,
                    12,
                    10
                ),
                shirt
            );

        shoulder.position.set(
            x,
            1.61,
            0
        );

        root.add(shoulder);
    }


    /* =============================
       ARMS
    ============================= */

    function makeArm(side){

        const armRoot=
            new THREE.Group();

        armRoot.position.set(
            side*.39,
            1.56,
            0
        );

        const upper=
            new THREE.Mesh(
                new THREE.CapsuleGeometry(
                    .075,
                    .31,
                    6,
                    10
                ),
                shirt
            );

        upper.position.y=-.19;

        armRoot.add(upper);

        const forearmPivot=
            new THREE.Group();

        forearmPivot.position.y=-.39;

        armRoot.add(
            forearmPivot
        );

        const forearm=
            new THREE.Mesh(
                new THREE.CapsuleGeometry(
                    .067,
                    .28,
                    6,
                    10
                ),
                skin
            );

        forearm.position.y=-.17;

        forearmPivot.add(
            forearm
        );

        const hand=
            new THREE.Mesh(
                new THREE.SphereGeometry(
                    .085,
                    10,
                    8
                ),
                skin
            );

        hand.scale.set(
            .8,
            1.15,
            .7
        );

        hand.position.y=-.36;

        forearmPivot.add(hand);

        root.add(armRoot);

        return {
            root:armRoot,
            elbow:forearmPivot
        };
    }

    const leftArm=makeArm(-1);
    const rightArm=makeArm(1);


    /* =============================
       LEGS
    ============================= */

    function makeLeg(side){

        const legRoot=
            new THREE.Group();

        legRoot.position.set(
            side*.15,
            .86,
            0
        );

        const thigh=
            new THREE.Mesh(
                new THREE.CapsuleGeometry(
                    .10,
                    .36,
                    6,
                    10
                ),
                pants
            );

        thigh.position.y=-.23;

        legRoot.add(thigh);

        const knee=
            new THREE.Group();

        knee.position.y=-.48;

        legRoot.add(knee);

        const shin=
            new THREE.Mesh(
                new THREE.CapsuleGeometry(
                    .085,
                    .33,
                    6,
                    10
                ),
                pants
            );

        shin.position.y=-.20;

        knee.add(shin);

        const boot=
            new THREE.Mesh(
                new THREE.BoxGeometry(
                    .17,
                    .15,
                    .30
                ),
                leather
            );

        boot.position.set(
            0,
            -.42,
            .055
        );

        knee.add(boot);

        root.add(legRoot);

        return {
            root:legRoot,
            knee
        };
    }

    const leftLeg=makeLeg(-1);
    const rightLeg=makeLeg(1);


    /* =============================
       BELT
    ============================= */

    const belt=
        new THREE.Mesh(
            new THREE.BoxGeometry(
                .52,
                .09,
                .32
            ),
            leather
        );

    belt.position.y=1.05;

    root.add(belt);

    const buckle=
        new THREE.Mesh(
            new THREE.BoxGeometry(
                .10,
                .07,
                .025
            ),
            metal
        );

    buckle.position.set(
        0,
        1.05,
        .175
    );

    root.add(buckle);


    /* =============================
       REVOLVER
    ============================= */

    if(type!=="civilian"){

        const gun=
            new THREE.Group();

        const barrel=
            new THREE.Mesh(
                new THREE.CylinderGeometry(
                    .025,
                    .025,
                    .30,
                    10
                ),
                metal
            );

        barrel.rotation.x=
            Math.PI/2;

        gun.add(barrel);

        const handle=
            new THREE.Mesh(
                new THREE.BoxGeometry(
                    .07,
                    .15,
                    .06
                ),
                leather
            );

        handle.position.set(
            0,
            -.09,
            .10
        );

        handle.rotation.x=-.25;

        gun.add(handle);

        gun.position.set(
            .45,
            1.05,
            .08
        );

        root.add(gun);

        root.userData.gun=gun;
    }


    root.userData.leftArm=
        leftArm.root;

    root.userData.rightArm=
        rightArm.root;

    root.userData.leftElbow=
        leftArm.elbow;

    root.userData.rightElbow=
        rightArm.elbow;

    root.userData.leftLeg=
        leftLeg.root;

    root.userData.rightLeg=
        rightLeg.root;

    root.userData.leftKnee=
        leftLeg.knee;

    root.userData.rightKnee=
        rightLeg.knee;


    root.traverse(object=>{

        if(object.isMesh){

            object.castShadow=true;
            object.receiveShadow=true;
        }
    });

    return root;
}


/* =====================================================
   NPC CREATION
===================================================== */

function updateNPC(npc,dt,time){

    if(npc.userData.dead)
        return;

    const data=
        npc.userData;

    const player=
        getPlayerPosition();

    const playerFlat=
        new THREE.Vector3(
            player.x,
            0,
            player.z
        );

    const npcFlat=
        new THREE.Vector3(
            npc.position.x,
            0,
            npc.position.z
        );

    const distance=
        npcFlat.distanceTo(
            playerFlat
        );


    /* CIVILIANS */

    if(data.type==="civilian"){

        if(distance<3){

            data.state="flee";
        }

        else if(
            data.state==="flee"
            &&
            distance>7
        ){

            data.state="wander";

            data.target=
                randomGroundPoint();
        }
    }


    /* OUTLAWS */

    else{

        if(
            distance<8.5
            &&
            (
                data.state==="wander"
                ||
                data.state==="idle"
            )
        ){

            data.state="alert";

            data.alertTimer=
                random(.9,1.5);
        }

        if(
            data.state==="chase"
            &&
            distance<3.2
        ){

            data.state="combat";
        }

        if(
            data.state==="combat"
            &&
            distance>5
        ){

            data.state="chase";
        }
    }


    /* WANDER */

    if(data.state==="wander"){

        const d=
            npc.position.distanceTo(
                data.target
            );

        if(d<.35){

            data.state="idle";

            data.wait=
                random(1.2,3.5);
        }

        else{

            moveNPC(
                npc,
                data.target,
                data.speed,
                dt
            );

            animateCharacter(
                npc,
                time,
                .7
            );
        }
    }


    /* IDLE */

    else if(data.state==="idle"){

        data.wait-=dt;

        if(data.wait<=0){

            data.target=
                randomGroundPoint();

            data.state="wander";
        }
    }


    /* ALERT */

    else if(data.state==="alert"){

        faceNPC(
            npc,
            playerFlat,
            dt
        );

        data.alertTimer-=dt;

        if(data.alertTimer<=0){

            data.state="chase";
        }
    }


    /* CHASE */

    else if(data.state==="chase"){

        moveNPC(
            npc,
            playerFlat,
            data.speed*1.15,
            dt
        );

        animateCharacter(
            npc,
            time,
            1
        );
    }


    /* COMBAT */

    else if(data.state==="combat"){

        faceNPC(
            npc,
            playerFlat,
            dt
        );

        data.repositionTimer-=dt;

        if(data.repositionTimer<=0){

            data.repositionTimer=
                random(1.2,2.8);

            data.strafeDirection*=-1;
        }

        /*
           Outlaws move sideways instead
           of charging directly into you.
        */

        const toward=
            playerFlat.clone()
            .sub(npc.position);

        toward.y=0;
        toward.normalize();

        const side=
            new THREE.Vector3(
                toward.z,
                0,
                -toward.x
            );

        npc.position.addScaledVector(
            side,
            data.strafeDirection
            *data.speed
            *.38
            *dt
        );

        animateCharacter(
            npc,
            time,
            .45
        );

        data.attackTimer-=dt;

        if(data.attackTimer<=0){

            data.attackTimer=
                data.type==="heavy"
                ?2.4
                :2.8;

            enemyShoot(npc);
        }
    }


    /* FLEE */

    else if(data.state==="flee"){

        const direction=
            npc.position.clone()
            .sub(playerFlat);

        direction.y=0;
        direction.normalize();

        const target=
            npc.position.clone()
            .addScaledVector(
                direction,
                4
            );

        moveNPC(
            npc,
            target,
            data.speed*1.3,
            dt
        );

        animateCharacter(
            npc,
            time,
            1
        );
    }
}


/* =====================================================
   ENEMY SHOOTING
===================================================== */

function animateCharacter(
    npc,
    time,
    intensity
){

    const model=
        npc.userData.model;

    const swing=
        Math.sin(
            time*.0065
            *intensity
            +npc.userData.phase
        )*.50;

    model.userData.leftLeg.rotation.x=
        swing;

    model.userData.rightLeg.rotation.x=
        -swing;

    model.userData.leftArm.rotation.x=
        -swing*.6;

    model.userData.rightArm.rotation.x=
        swing*.6;

    model.userData.leftKnee.rotation.x=
        Math.max(
            0,
            -swing*.5
        );

    model.userData.rightKnee.rotation.x=
        Math.max(
            0,
            swing*.5
        );
}


/* =====================================================
   NPC MOVEMENT
===================================================== */

function moveNPC(
    npc,
    target,
    speed,
    dt
){

    const direction=
        target.clone()
        .sub(npc.position);

    direction.y=0;

    if(direction.lengthSq()<.001)
        return;

    direction.normalize();

    npc.position.addScaledVector(
        direction,
        speed*dt
    );

    const angle=
        Math.atan2(
            direction.x,
            direction.z
        );

    npc.rotation.y=
        dampAngle(
            npc.rotation.y,
            angle,
            7,
            dt
        );
}


function faceNPC(
    npc,
    target,
    dt
){

    const direction=
        target.clone()
        .sub(npc.position);

    const angle=
        Math.atan2(
            direction.x,
            direction.z
        );

    npc.rotation.y=
        dampAngle(
            npc.rotation.y,
            angle,
            9,
            dt
        );
}


/* =====================================================
   RAY VISUAL
===================================================== */

function dampAngle(
    current,
    target,
    lambda,
    dt
){

    let difference=
        target-current;

    difference=
        Math.atan2(
            Math.sin(difference),
            Math.cos(difference)
        );

    return current+
        difference*
        (
            1-
            Math.exp(
                -lambda*dt
            )
        );
}


function random(a,b){

    return a+
        Math.random()
        *(b-a);
}


return { createHuman,updateNPC };
}
