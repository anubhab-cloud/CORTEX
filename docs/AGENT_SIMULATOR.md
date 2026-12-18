# Intelligent agents

[Grid policies](../apps/api/app/engines/robot.py) run against the exact same initial grid. The default 4×4 environment places the robot at cell 0, dirt at 1, 6 and 15, and walls at 5 and 9.

| PEAS dimension | Definition |
|---|---|
| Performance | Dirt removed, actions performed and movement cost. Each move costs one. |
| Environment | A 2×2 to 6×6 grid with dirt and walls |
| Actuators | Move orthogonally, clean the current cell, stop |
| Sensors | Reflex observes current position, local dirt and available neighbors. Goal-based policy also receives the map and dirt positions. |

The reflex policy cleans, otherwise steps to the lowest-index open neighbor. It can loop until the step budget. The goal-based policy cleans the current cell or uses BFS to move toward the lowest-index dirty cell. It stops on completion, a limit or a blocked route. The selected target order does not optimize total tour cost. Playback displays percept, action and resulting state.
