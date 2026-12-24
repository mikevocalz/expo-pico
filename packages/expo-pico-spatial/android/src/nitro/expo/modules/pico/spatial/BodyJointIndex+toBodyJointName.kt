package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.BodyJointName
import com.pico.spatial.tracking.body.BodyJoint

internal fun BodyJoint.Index.toBodyJointName(): BodyJointName =
  when (this) {
    BodyJoint.Index.PELVIS -> BodyJointName.PELVIS
    BodyJoint.Index.LEFT_HIP -> BodyJointName.LEFT_HIP
    BodyJoint.Index.RIGHT_HIP -> BodyJointName.RIGHT_HIP
    BodyJoint.Index.SPINE1 -> BodyJointName.SPINE1
    BodyJoint.Index.LEFT_KNEE -> BodyJointName.LEFT_KNEE
    BodyJoint.Index.RIGHT_KNEE -> BodyJointName.RIGHT_KNEE
    BodyJoint.Index.SPINE2 -> BodyJointName.SPINE2
    BodyJoint.Index.LEFT_ANKLE -> BodyJointName.LEFT_ANKLE
    BodyJoint.Index.RIGHT_ANKLE -> BodyJointName.RIGHT_ANKLE
    BodyJoint.Index.SPINE3 -> BodyJointName.SPINE3
    BodyJoint.Index.LEFT_FOOT -> BodyJointName.LEFT_FOOT
    BodyJoint.Index.RIGHT_FOOT -> BodyJointName.RIGHT_FOOT
    BodyJoint.Index.NECK -> BodyJointName.NECK
    BodyJoint.Index.LEFT_COLLAR -> BodyJointName.LEFT_COLLAR
    BodyJoint.Index.RIGHT_COLLAR -> BodyJointName.RIGHT_COLLAR
    BodyJoint.Index.HEAD -> BodyJointName.HEAD
    BodyJoint.Index.LEFT_SHOULDER -> BodyJointName.LEFT_SHOULDER
    BodyJoint.Index.RIGHT_SHOULDER -> BodyJointName.RIGHT_SHOULDER
    BodyJoint.Index.LEFT_ELBOW -> BodyJointName.LEFT_ELBOW
    BodyJoint.Index.RIGHT_ELBOW -> BodyJointName.RIGHT_ELBOW
    BodyJoint.Index.LEFT_WRIST -> BodyJointName.LEFT_WRIST
    BodyJoint.Index.RIGHT_WRIST -> BodyJointName.RIGHT_WRIST
    BodyJoint.Index.LEFT_HAND -> BodyJointName.LEFT_HAND
    BodyJoint.Index.RIGHT_HAND -> BodyJointName.RIGHT_HAND
    else -> BodyJointName.UNKNOWN
  }
